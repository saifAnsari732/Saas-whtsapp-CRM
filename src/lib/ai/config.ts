import type { SupabaseClient } from '@/lib/supabase'
import { getAdminDb } from '@/lib/firebase/admin'
import { decrypt } from '@/lib/whatsapp/encryption'
import type { AiConfig } from './types'

interface AiConfigRow {
  provider: 'openai' | 'anthropic' | 'gemini'
  model: string
  api_key: string
  system_prompt: string | null
  is_active: boolean
  auto_reply_enabled: boolean
  auto_reply_max_per_conversation: number
  handoff_agent_id: string | null
  embeddings_api_key: string | null
  auto_reply_scope?: 'all' | 'assigned_templates' | null
  assigned_templates?: string[] | null
}

const CONFIG_COLUMNS =
  'provider, model, api_key, system_prompt, is_active, auto_reply_enabled, auto_reply_max_per_conversation, handoff_agent_id, embeddings_api_key'

/**
 * Load and decrypt the account's AI config for *use* (draft or
 * auto-reply). Returns `null` when there's no row or the master switch
 * (`is_active`) is off — both mean "AI is not available", which callers
 * treat identically. Throws only if the stored key can't be decrypted
 * (mismatched `ENCRYPTION_KEY`), so that distinct failure surfaces
 * rather than looking like "not configured".
 *
 * Works with any client: pass the RLS-scoped SSR client from a
 * dashboard route, or the service-role admin client from the webhook.
 */
async function readFirestoreAiConfig(accountId: string): Promise<AiConfigRow | null> {
  if (process.env.NODE_ENV === 'test') return null
  try {
    const fDb = getAdminDb()
    const nested = await fDb.doc(`accounts/${accountId}/ai_config/config`).get()
    if (nested.exists) return (nested.data() as AiConfigRow) ?? null
    const top = await fDb.collection('ai_configs').doc(accountId).get()
    if (top.exists) return (top.data() as AiConfigRow) ?? null
  } catch (err) {
    console.warn('[ai config] Firestore read fallback warning:', err)
  }
  return null
}

export async function loadAiConfig(
  db: SupabaseClient,
  accountId: string,
  opts: { requireActive?: boolean } = {},
): Promise<AiConfig | null> {
  const { requireActive = true } = opts
  const { data: sbData, error } = await db
    .from('ai_configs')
    .select('*')
    .eq('account_id', accountId)
    .maybeSingle()

  if (error) throw error
  const data = sbData || (await readFirestoreAiConfig(accountId))
  if (!data) return null

  const row = data as AiConfigRow
  const resolvedProvider: 'openai' | 'anthropic' | 'gemini' =
    row.provider === 'openai' && typeof row.model === 'string' && row.model.startsWith('gemini|')
      ? 'gemini'
      : row.provider
  const resolvedModel =
    row.provider === 'openai' && typeof row.model === 'string' && row.model.startsWith('gemini|')
      ? row.model.replace('gemini|', '')
      : row.model
  // The Playground passes requireActive:false so an admin can test the
  // agent before flipping the master switch on.
  if (requireActive && !row.is_active) return null
  // Defensive: the column is NOT NULL, but a partial write / manual DB
  // edit could leave it empty. Treat a missing key as "not configured"
  // rather than letting decrypt() throw on null.
  if (!row.api_key) return null

  // The embeddings key is optional and independent of the chat key —
  // a corrupt/undecryptable one should downgrade to lexical KB, not
  // take down draft/auto-reply, so decrypt failures are swallowed here.
  let embeddingsApiKey: string | null = null
  if (row.embeddings_api_key) {
    try {
      embeddingsApiKey = decrypt(row.embeddings_api_key)
    } catch {
      // Not silent — a rotated/mismatched ENCRYPTION_KEY here means
      // semantic search quietly stops working, so leave a breadcrumb.
      console.error(
        `[ai config] embeddings key for account ${accountId} could not be decrypted — check ENCRYPTION_KEY; semantic search is disabled until it is re-entered.`,
      )
      embeddingsApiKey = null
    }
  }

  let autoReplyScope: 'all' | 'assigned_templates' = row.auto_reply_scope === 'assigned_templates' ? 'assigned_templates' : 'all'
  let assignedTemplates: string[] = Array.isArray(row.assigned_templates) ? row.assigned_templates : []

  // Check metadata tag in system_prompt as fallback if column not yet set
  if (row.system_prompt && row.system_prompt.includes('<!-- AI_TEMPLATE_SCOPE:')) {
    try {
      const match = row.system_prompt.match(/<!-- AI_TEMPLATE_SCOPE:(.*?) -->/)
      if (match && match[1]) {
        const meta = JSON.parse(match[1])
        if (meta.scope) autoReplyScope = meta.scope
        if (Array.isArray(meta.templates)) assignedTemplates = meta.templates
      }
    } catch {}
  }

  return {
    provider: resolvedProvider,
    model: resolvedModel,
    apiKey: decrypt(row.api_key),
    systemPrompt: row.system_prompt ? row.system_prompt.replace(/<!-- AI_TEMPLATE_SCOPE:.*? -->/g, '').trim() : null,
    isActive: row.is_active,
    autoReplyEnabled: row.auto_reply_enabled,
    autoReplyMaxPerConversation: row.auto_reply_max_per_conversation,
    handoffAgentId: row.handoff_agent_id,
    embeddingsApiKey,
    autoReplyScope,
    assignedTemplates,
  }
}

/**
 * Load + decrypt just the embeddings key, independent of `is_active`.
 * Used by the knowledge-base ingest routes so the KB gets embedded (and
 * semantic search works) whenever an embeddings key is present, even if
 * the assistant's master switch is currently off.
 *
 * Returns `{ key, corrupt }`: `key` is null when there's no key OR it
 * can't be decrypted; `corrupt` distinguishes those cases so callers can
 * warn ("a key is set but unusable") rather than silently indexing
 * lexical-only and reporting success.
 */
export async function loadEmbeddingsKey(
  db: SupabaseClient,
  accountId: string,
): Promise<{ key: string | null; corrupt: boolean }> {
  const { data: sbData, error } = await db
    .from('ai_configs')
    .select('embeddings_api_key')
    .eq('account_id', accountId)
    .maybeSingle()
  if (error) return { key: null, corrupt: false }
  const data = sbData || (await readFirestoreAiConfig(accountId))
  if (!data?.embeddings_api_key) return { key: null, corrupt: false }
  try {
    return { key: decrypt(data.embeddings_api_key), corrupt: false }
  } catch {
    console.error(
      `[ai config] embeddings key for account ${accountId} could not be decrypted — check ENCRYPTION_KEY.`,
    )
    return { key: null, corrupt: true }
  }
}
