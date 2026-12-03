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

type Params = { params: Promise<{ id: string }> }

/**
 * GET /api/ai/knowledge/[id] — full document from Firebase Firestore.
 */
export async function GET(request: Request, { params }: Params) {
  try {
    const { accountId } = await getCurrentAccount(request)
    const { id } = await params
    const db = getAdminDb()
    const docSnap = await db
      .collection('accounts')
      .doc(accountId)
      .collection('ai_knowledge_documents')
      .doc(id)
      .get()
    if (!docSnap.exists) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const data = docSnap.data() || {}
    return NextResponse.json(
      {
        id: docSnap.id,
        title: data.title || '',
        content: data.content || '',
        updated_at: data.updated_at || data.created_at || null,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } },
    )
  } catch (err) {
    return toErrorResponse(err)
  }
}

/**
 * PATCH /api/ai/knowledge/[id]  (admin+) — update title/content in Firestore and
 * re-index when content changed.
 */
export async function PATCH(request: Request, { params }: Params) {
  try {
    const { supabase, accountId, userId } = await requireRole('admin', request)
    const limit = checkRateLimit(`ai-kb:${userId}`, RATE_LIMITS.adminAction)
    if (!limit.success) return rateLimitResponse(limit)

    const { id } = await params
    const body = await request.json().catch(() => null)
    const title = typeof body?.title === 'string' ? body.title.trim() : undefined
    const content = typeof body?.content === 'string' ? body.content.trim() : undefined
    if (title === undefined && content === undefined) {
      return NextResponse.json({ error: 'Nothing to update' }, { status: 400 })
    }
    if (title !== undefined && !title) {
      return NextResponse.json({ error: 'title cannot be empty' }, { status: 400 })
    }
    if (content !== undefined && !content) {
      return NextResponse.json({ error: 'content cannot be empty' }, { status: 400 })
    }

    const db = getAdminDb()
    const docRef = db
      .collection('accounts')
      .doc(accountId)
      .collection('ai_knowledge_documents')
      .doc(id)
    const existing = await docRef.get()
    if (!existing.exists) return NextResponse.json({ error: 'Not found' }, { status: 404 })

    const update: Record<string, string> = {
      updated_at: new Date().toISOString(),
    }
    if (title !== undefined) update.title = title
    if (content !== undefined) update.content = content

    await docRef.set(cleanForFirestore(update), { merge: true })

    if (content !== undefined) {
      const { key: embeddingsApiKey, corrupt } = await loadEmbeddingsKey(
        supabase,
        accountId,
      )
      try {
        await ingestDocument(supabase, accountId, { embeddingsApiKey }, id, content)
      } catch (err) {
        const message = err instanceof AiError ? err.message : 'indexing failed'
        console.error('[ai/knowledge/[id] PATCH] ingest error:', err)
        return NextResponse.json(
          {
            success: true,
            warning: `Updated, but semantic indexing failed (${message}). Lexical search still works; use Reindex to retry.`,
          },
          { status: 200 },
        )
      }
      if (corrupt) {
        return NextResponse.json({
          success: true,
          warning:
            'Updated with keyword search only — your embeddings key could not be decrypted (check ENCRYPTION_KEY, then re-enter the key).',
        })
      }
    }

    return NextResponse.json({ success: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}

/**
 * DELETE /api/ai/knowledge/[id]  (admin+) — delete document from Firestore.
 */
export async function DELETE(request: Request, { params }: Params) {
  try {
    const { accountId } = await requireRole('admin', request)
    const { id } = await params
    const db = getAdminDb()
    await db
      .collection('accounts')
      .doc(accountId)
      .collection('ai_knowledge_documents')
      .doc(id)
      .delete()
    return NextResponse.json({ success: true })
  } catch (err) {
    return toErrorResponse(err)
  }
}
