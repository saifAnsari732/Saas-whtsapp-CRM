import { NextResponse } from 'next/server'
import {
  getCurrentAccount,
  requireRole,
  toErrorResponse,
} from '@/lib/auth/account'
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin'
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit'
import { encrypt, decrypt } from '@/lib/whatsapp/encryption'
import { validateAiCredentials } from '@/lib/ai/validate'
import { embedTexts } from '@/lib/ai/embeddings'
import { AiError, type AiProvider } from '@/lib/ai/types'

function bad(message: string) {
  return NextResponse.json({ error: message }, { status: 400 })
}

async function readAiConfigDoc(accountId: string): Promise<Record<string, any> | null> {
  try {
    const db = getAdminDb()
    const nested = await db.doc(`accounts/${accountId}/ai_config/config`).get()
    if (nested.exists) return nested.data() || null
    const top = await db.collection('ai_configs').doc(accountId).get()
    if (top.exists) return top.data() || null
  } catch (fsErr) {
    console.warn('[ai/config] Firestore read warning:', fsErr)
  }
  return null
}

/**
 * GET /api/ai/config
 *
 * Any member may read the config so the inbox/settings/agents hub can reflect
 * whether AI is set up. Encrypted keys are NEVER returned — only `has_key` /
 * `has_embeddings_key` flags.
 */
export async function GET(request: Request) {
  try {
    const { accountId } = await getCurrentAccount(request)
    const data = await readAiConfigDoc(accountId)

    if (!data) {
      return NextResponse.json(
        { configured: false },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } },
      )
    }

    let { provider, model } = data
    if (provider === 'openai' && typeof model === 'string' && model.startsWith('gemini|')) {
      provider = 'gemini'
      model = model.replace('gemini|', '')
    }

    let auto_reply_scope = data.auto_reply_scope === 'assigned_templates' ? 'assigned_templates' : 'all'
    let assigned_templates = Array.isArray(data.assigned_templates) ? data.assigned_templates : []
    let system_prompt = data.system_prompt ?? ''

    if (system_prompt && system_prompt.includes('<!-- AI_TEMPLATE_SCOPE:')) {
      try {
        const match = system_prompt.match(/<!-- AI_TEMPLATE_SCOPE:(.*?) -->/)
        if (match && match[1]) {
          const meta = JSON.parse(match[1])
          if (meta.scope) auto_reply_scope = meta.scope
          if (Array.isArray(meta.templates)) assigned_templates = meta.templates
        }
      } catch {}
      system_prompt = system_prompt.replace(/<!-- AI_TEMPLATE_SCOPE:.*? -->/g, '').trim()
    }

    const { api_key, embeddings_api_key, provider: _p, model: _m, ...safe } = data
    return NextResponse.json(
      {
        configured: true,
        has_key: !!api_key,
        has_embeddings_key: !!embeddings_api_key,
        provider,
        model,
        ...safe,
        system_prompt,
        auto_reply_scope,
        assigned_templates,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    )
  } catch (err) {
    return toErrorResponse(err)
  }
}

/**
 * POST /api/ai/config  (admin+)
 *
 * Upsert the account's AI config. Validates the key with the provider
 * before persisting (mirrors the WhatsApp config verifying with Meta
 * first), then stores the key AES-256-GCM-encrypted. When `api_key` is
 * omitted the existing stored key is reused (the form sends it only
 * when the user re-enters it).
 */
export async function POST(request: Request) {
  try {
    const { accountId, userId } = await requireRole('admin', request)

    const limit = checkRateLimit(`ai-config:${userId}`, RATE_LIMITS.adminAction)
    if (!limit.success) return rateLimitResponse(limit)

    const body = await request.json().catch(() => null)
    if (!body || typeof body !== 'object') return bad('Invalid request body')

    const provider = body.provider as AiProvider
    if (provider !== 'openai' && provider !== 'anthropic' && provider !== 'gemini') {
      return bad('provider must be "openai", "anthropic", or "gemini"')
    }
    const model = typeof body.model === 'string' ? body.model.trim() : ''
    if (!model) return bad('model is required')

    const systemPrompt =
      typeof body.system_prompt === 'string' && body.system_prompt.trim()
        ? body.system_prompt.trim()
        : null
    const isActive = body.is_active === true
    const autoReplyEnabled = Boolean(body.auto_reply_enabled)

    let maxAutoReplies = typeof body.auto_reply_max_per_conversation === 'number' ? body.auto_reply_max_per_conversation : 3
    if (!Number.isFinite(maxAutoReplies)) maxAutoReplies = 3
    maxAutoReplies = Math.min(50, Math.max(1, Math.floor(maxAutoReplies)))

    const db = getAdminDb()

    // Handoff routing target for auto-reply: verify the user belongs to this account in Firestore.
    const rawHandoff =
      typeof body.handoff_agent_id === 'string' ? body.handoff_agent_id.trim() : ''
    const handoffProvided = 'handoff_agent_id' in body
    let handoffAgentId: string | null = null
    if (rawHandoff) {
      const memberDoc = await db.collection('users').doc(rawHandoff).get()
      const memberData = memberDoc.exists ? memberDoc.data() : null
      const memberAccountId = memberData?.accountId || memberData?.account_id
      if (!memberDoc.exists || memberAccountId !== accountId) {
        return bad('handoff_agent_id must be a member of this account')
      }
      handoffAgentId = rawHandoff
    }

    const rawKey = typeof body.api_key === 'string' ? body.api_key.trim() : ''

    const rawEmbeddingsKey =
      typeof body.embeddings_api_key === 'string'
        ? body.embeddings_api_key.trim()
        : ''
    const clearEmbeddingsKey = body.embeddings_api_key === null

    // Read existing config strictly from Firestore.
    const existing = await readAiConfigDoc(accountId)

    let apiKeyPlain: string
    if (rawKey) {
      apiKeyPlain = rawKey
    } else if (existing?.api_key) {
      try {
        apiKeyPlain = decrypt(existing.api_key)
      } catch {
        return bad('Stored API key could not be decrypted — re-enter your key.')
      }
    } else {
      return bad('api_key is required')
    }

    const existingProvider =
      existing?.provider === 'openai' && typeof existing?.model === 'string' && existing.model.startsWith('gemini|')
        ? 'gemini'
        : existing?.provider
    const existingModel =
      existing?.provider === 'openai' && typeof existing?.model === 'string' && existing.model.startsWith('gemini|')
        ? existing.model.replace('gemini|', '')
        : existing?.model

    const credentialsChanged =
      !existing ||
      rawKey !== '' ||
      provider !== existingProvider ||
      model !== existingModel

    if (credentialsChanged) {
      try {
        await validateAiCredentials({
          provider,
          model,
          apiKey: apiKeyPlain,
          systemPrompt,
          isActive,
          autoReplyEnabled,
          autoReplyMaxPerConversation: maxAutoReplies,
          handoffAgentId: null,
          embeddingsApiKey: null,
        })
      } catch (err) {
        if (err instanceof AiError) {
          return NextResponse.json(
            { error: err.message, code: err.code },
            { status: 400 },
          )
        }
        console.error('[ai/config POST] validation error:', err)
        return bad('Could not validate the API key with the provider.')
      }
    }

    if (rawEmbeddingsKey) {
      try {
        await embedTexts(rawEmbeddingsKey, ['ping'])
      } catch (err) {
        if (err instanceof AiError) {
          return NextResponse.json(
            { error: `Embeddings key: ${err.message}`, code: err.code },
            { status: 400 },
          )
        }
        console.error('[ai/config POST] embeddings validation error:', err)
        return bad('Could not validate the embeddings key.')
      }
    }

    const autoReplyScope = body.auto_reply_scope === 'assigned_templates' ? 'assigned_templates' : 'all'
    const assignedTemplates = Array.isArray(body.assigned_templates)
      ? body.assigned_templates.filter((t: unknown) => typeof t === 'string' && (t as string).trim()).map((t: unknown) => (t as string).trim())
      : []

    const cleanPrompt =
      typeof body.system_prompt === 'string' && body.system_prompt.trim()
        ? body.system_prompt.replace(/<!-- AI_TEMPLATE_SCOPE:.*? -->/g, '').trim()
        : ''

    const encryptedKey = rawKey ? encrypt(rawKey) : existing?.api_key
    const nowIso = new Date().toISOString()

    const fsPayload: Record<string, unknown> = cleanForFirestore({
      account_id: accountId,
      created_by: existing?.created_by || userId,
      updated_by: userId,
      provider,
      model,
      api_key: encryptedKey,
      system_prompt: cleanPrompt,
      is_active: isActive,
      auto_reply_enabled: autoReplyEnabled,
      auto_reply_max_per_conversation: maxAutoReplies,
      auto_reply_scope: autoReplyScope,
      assigned_templates: assignedTemplates,
      handoff_agent_id: handoffProvided ? handoffAgentId : (existing?.handoff_agent_id ?? null),
      embeddings_api_key: rawEmbeddingsKey
        ? encrypt(rawEmbeddingsKey)
        : clearEmbeddingsKey
          ? null
          : (existing?.embeddings_api_key ?? null),
      updated_at: nowIso,
      created_at: existing?.created_at || nowIso,
    })

    await Promise.all([
      db.doc(`accounts/${accountId}/ai_config/config`).set(fsPayload, { merge: true }),
      db.collection('ai_configs').doc(accountId).set(fsPayload, { merge: true }),
    ])

    return NextResponse.json({ success: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}

/**
 * DELETE /api/ai/config  (admin+)
 *
 * Removes the account's AI config from Firestore.
 */
export async function DELETE(request: Request) {
  try {
    const { accountId } = await requireRole('admin', request)
    const db = getAdminDb()

    await Promise.all([
      db.doc(`accounts/${accountId}/ai_config/config`).delete().catch(() => {}),
      db.collection('ai_configs').doc(accountId).delete().catch(() => {}),
    ])

    return NextResponse.json({ success: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}
