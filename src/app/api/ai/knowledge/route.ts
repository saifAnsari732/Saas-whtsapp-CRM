import { NextResponse } from 'next/server'
import {
  getCurrentAccount,
  requireRole,
  toErrorResponse,
} from '@/lib/auth/account'
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin'
import { checkRateLimit, rateLimitResponse, RATE_LIMITS } from '@/lib/rate-limit'
import { loadEmbeddingsKey } from '@/lib/ai/config'
import { ingestDocument } from '@/lib/ai/knowledge'
import { AiError } from '@/lib/ai/types'

/**
 * GET /api/ai/knowledge
 *
 * List the account's knowledge-base documents from Firebase Firestore.
 */
export async function GET(request: Request) {
  try {
    const { accountId } = await getCurrentAccount(request)
    const db = getAdminDb()
    const snap = await db
      .collection('accounts')
      .doc(accountId)
      .collection('ai_knowledge_documents')
      .orderBy('updated_at', 'desc')
      .get()
      .catch(() => ({ docs: [] } as any))

    const documents = snap.docs.map((d: any) => {
      const data = d.data() || {}
      return {
        id: d.id,
        title: data.title || '',
        updated_at: data.updated_at || data.created_at || new Date().toISOString(),
      }
    })

    return NextResponse.json(
      { documents },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    )
  } catch (err) {
    return toErrorResponse(err)
  }
}

/**
 * POST /api/ai/knowledge  (admin+)
 *
 * Create a knowledge-base document in Firebase Firestore, then chunk + embed it.
 */
export async function POST(request: Request) {
  try {
    const { supabase, accountId, userId } = await requireRole('admin', request)
    const limit = checkRateLimit(`ai-kb:${userId}`, RATE_LIMITS.adminAction)
    if (!limit.success) return rateLimitResponse(limit)

    const body = await request.json().catch(() => null)
    const title = typeof body?.title === 'string' ? body.title.trim() : ''
    const content = typeof body?.content === 'string' ? body.content.trim() : ''
    if (!title || !content) {
      return NextResponse.json(
        { error: 'title and content are required' },
        { status: 400 },
      )
    }

    const db = getAdminDb()
    const nowIso = new Date().toISOString()
    const docRef = db
      .collection('accounts')
      .doc(accountId)
      .collection('ai_knowledge_documents')
      .doc()

    await docRef.set(
      cleanForFirestore({
        id: docRef.id,
        account_id: accountId,
        created_by: userId,
        title,
        content,
        created_at: nowIso,
        updated_at: nowIso,
      }),
    )

    const { key: embeddingsApiKey, corrupt } = await loadEmbeddingsKey(
      supabase,
      accountId,
    )
    try {
      await ingestDocument(
        supabase,
        accountId,
        { embeddingsApiKey },
        docRef.id,
        content,
      )
    } catch (err) {
      const message = err instanceof AiError ? err.message : 'indexing failed'
      console.error('[ai/knowledge POST] ingest error:', err)
      return NextResponse.json(
        {
          success: true,
          id: docRef.id,
          warning: `Saved, but semantic indexing failed (${message}). Lexical search still works; use Reindex to retry.`,
        },
        { status: 200 },
      )
    }

    if (corrupt) {
      return NextResponse.json({
        success: true,
        id: docRef.id,
        warning:
          'Saved with keyword search only — your embeddings key could not be decrypted (check ENCRYPTION_KEY, then re-enter the key).',
      })
    }
    return NextResponse.json({ success: true, id: docRef.id })
  } catch (err) {
    return toErrorResponse(err)
  }
}
