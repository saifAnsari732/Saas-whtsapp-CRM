// ============================================================
// GET   /api/v1/contacts/{id} — read a contact  (scope: contacts:read)
// PATCH /api/v1/contacts/{id} — update a contact (scope: contacts:write)
// Backed by Firebase Firestore
// ============================================================

import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';

export const dynamic = 'force-dynamic';

function serializeDoc(docId: string, data: Record<string, any>) {
  const rawTags = Array.isArray(data.tags) ? data.tags : [];
  const tags = rawTags.map((t: any) =>
    typeof t === 'string'
      ? { id: t, name: t, color: '#10b981' }
      : { id: t.id || t.name, name: t.name || t.id, color: t.color || '#10b981' }
  );
  const cAt = data.created_at || data.createdAt || new Date().toISOString();
  const uAt = data.updated_at || data.updatedAt || cAt;
  return {
    id: docId,
    phone: data.phone || '',
    name: data.name ?? null,
    email: data.email ?? null,
    company: data.company ?? null,
    avatar_url: data.avatar_url || data.avatarUrl || null,
    tags,
    created_at: cAt,
    updated_at: uAt,
  };
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'contacts:read');
    const { id } = await params;

    const db = getAdminDb();
    const doc = await db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('contacts')
      .doc(id)
      .get();

    if (!doc.exists) return fail('not_found', 'Contact not found', 404);
    return ok(serializeDoc(doc.id, doc.data() || {}));
  } catch (err) {
    return toApiErrorResponse(err);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'contacts:write');
    const { id } = await params;

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object') {
      return fail('bad_request', 'Request body must be a JSON object', 400);
    }

    const db = getAdminDb();
    const ref = db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('contacts')
      .doc(id);

    const existing = await ref.get();
    if (!existing.exists) return fail('not_found', 'Contact not found', 404);

    const updates: Record<string, unknown> = {};
    for (const field of ['name', 'email', 'company'] as const) {
      if (!(field in body)) continue;
      const value = body[field];
      if (value === null || typeof value === 'string') {
        updates[field] = value;
      } else {
        return fail('bad_request', `'${field}' must be a string or null`, 400);
      }
    }

    if (Array.isArray(body.tags)) {
      updates.tags = body.tags.filter((t): t is string => typeof t === 'string');
    }

    const nowIso = new Date().toISOString();
    updates.updated_at = nowIso;
    updates.updatedAt = nowIso;

    await ref.set(cleanForFirestore(updates), { merge: true });
    const updated = await ref.get();
    return ok(serializeDoc(updated.id, updated.data() || {}));
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
