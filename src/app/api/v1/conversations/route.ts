// ============================================================
// GET /api/v1/conversations — list conversations (scope: conversations:read)
// Backed by Firebase Firestore: `accounts/{accountId}/conversations`
// ============================================================

import { getAdminDb } from '@/lib/firebase/admin';
import { requireApiKey } from '@/lib/auth/api-context';
import { okList, toApiErrorResponse } from '@/lib/api/v1/respond';
import { parseListParams, buildPage } from '@/lib/api/v1/pagination';
import { serializeConversation } from '@/lib/api/v1/conversations';
import type { Conversation } from '@/types';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'conversations:read');
    const { limit } = parseListParams(request);
    const url = new URL(request.url);
    const status = url.searchParams.get('status');
    const contactId = url.searchParams.get('contact_id');

    const db = getAdminDb();
    const acctRef = db.collection('accounts').doc(ctx.accountId);

    const [convsSnap, contactsSnap] = await Promise.all([
      acctRef.collection('conversations').get(),
      acctRef.collection('contacts').get(),
    ]);

    const contactsMap = new Map<string, any>();
    contactsSnap.forEach((d) => contactsMap.set(d.id, { id: d.id, ...d.data() }));

    let items = convsSnap.docs.map((doc) => {
      const data = doc.data();
      const cid = data.contact_id || data.contactId;
      const contact = contactsMap.get(cid) || {
        id: cid || 'unknown',
        phone: data.contact_phone || '',
        name: data.contact_name || null,
        tags: [],
      };
      const cAt = data.created_at || data.createdAt || new Date().toISOString();
      const uAt = data.updated_at || data.updatedAt || cAt;
      return {
        id: doc.id,
        account_id: ctx.accountId,
        contact_id: cid,
        status: data.status || 'open',
        unread_count: data.unread_count || 0,
        last_message_text: data.last_message_text ?? null,
        last_message_at: data.last_message_at ?? uAt,
        created_at: cAt,
        updated_at: uAt,
        contact: {
          ...contact,
          tags: Array.isArray(contact.tags)
            ? contact.tags.map((t: any) =>
                typeof t === 'string'
                  ? { id: t, name: t, color: '#10b981' }
                  : t
              )
            : [],
        },
      };
    });

    if (status) items = items.filter((c) => c.status === status);
    if (contactId) items = items.filter((c) => c.contact_id === contactId);

    items.sort(
      (a, b) =>
        new Date(b.last_message_at || b.created_at).getTime() -
        new Date(a.last_message_at || a.created_at).getTime()
    );

    const paged = buildPage(items.slice(0, limit + 1), limit);
    return okList(
      paged.items.map((r) => serializeConversation(r as unknown as Conversation)),
      paged.nextCursor
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
