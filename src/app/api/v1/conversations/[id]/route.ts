// ============================================================
// GET /api/v1/conversations/{id} — read one conversation
// Backed by Firebase Firestore
// ============================================================

import { getAdminDb } from '@/lib/firebase/admin';
import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { serializeConversation } from '@/lib/api/v1/conversations';
import type { Conversation } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'conversations:read');
    const { id } = await params;

    const db = getAdminDb();
    const acctRef = db.collection('accounts').doc(ctx.accountId);
    const convDoc = await acctRef.collection('conversations').doc(id).get();

    if (!convDoc.exists) return fail('not_found', 'Conversation not found', 404);

    const data = convDoc.data() || {};
    const cid = data.contact_id || data.contactId;
    let contact: any = null;
    if (cid) {
      const cDoc = await acctRef.collection('contacts').doc(cid).get();
      if (cDoc.exists) {
        const cData = cDoc.data() || {};
        contact = {
          id: cDoc.id,
          ...cData,
          tags: Array.isArray(cData.tags)
            ? cData.tags.map((t: any) =>
                typeof t === 'string'
                  ? { id: t, name: t, color: '#10b981' }
                  : t
              )
            : [],
        };
      }
    }

    const cAt = data.created_at || data.createdAt || new Date().toISOString();
    const uAt = data.updated_at || data.updatedAt || cAt;

    return ok(
      serializeConversation({
        id: convDoc.id,
        account_id: ctx.accountId,
        contact_id: cid,
        status: data.status || 'open',
        unread_count: data.unread_count || 0,
        last_message_text: data.last_message_text ?? null,
        last_message_at: data.last_message_at ?? uAt,
        created_at: cAt,
        updated_at: uAt,
        contact,
      } as unknown as Conversation)
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
