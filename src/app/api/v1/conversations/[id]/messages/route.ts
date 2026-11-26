// ============================================================
// GET /api/v1/conversations/{id}/messages — list messages
// Backed by Firebase Firestore
// ============================================================

import { getAdminDb } from '@/lib/firebase/admin';
import { requireApiKey } from '@/lib/auth/api-context';
import { okList, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { parseListParams, buildPage } from '@/lib/api/v1/pagination';
import { serializeMessage } from '@/lib/api/v1/conversations';
import type { Message } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'messages:read');
    const { id } = await params;
    const { limit } = parseListParams(request);

    const db = getAdminDb();
    const convRef = db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('conversations')
      .doc(id);

    const convDoc = await convRef.get();
    if (!convDoc.exists) return fail('not_found', 'Conversation not found', 404);

    const snap = await convRef.collection('messages').get();
    const rows = snap.docs.map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        conversation_id: id,
        sender_type: d.sender_type || 'agent',
        content_type: d.content_type || 'text',
        content_text: d.content_text ?? null,
        media_url: d.media_url ?? null,
        template_name: d.template_name ?? null,
        message_id: d.message_id ?? null,
        status: d.status || 'sent',
        created_at: d.created_at || new Date().toISOString(),
      };
    });

    rows.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    const { items, nextCursor } = buildPage(rows.slice(0, limit + 1), limit);
    return okList(
      items.map((m) => serializeMessage(m as unknown as Message)),
      nextCursor
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
