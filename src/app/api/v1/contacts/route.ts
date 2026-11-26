// ============================================================
// GET  /api/v1/contacts  — list contacts (scope: contacts:read)
// POST /api/v1/contacts  — create/upsert contact (scope: contacts:write)
// Backed by Firebase Firestore: `accounts/{accountId}/contacts`
// ============================================================

import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import { requireApiKey } from '@/lib/auth/api-context';
import { logApiRequest } from '@/lib/api-keys/store';
import { ok, okList, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { parseListParams, buildPage } from '@/lib/api/v1/pagination';
import {
  sanitizePhoneForMeta,
  isValidE164,
  normalizePhone,
  phonesMatch,
} from '@/lib/whatsapp/phone-utils';

export const dynamic = 'force-dynamic';

function formatFirestoreContact(docId: string, data: Record<string, any>) {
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

export async function GET(request: Request) {
  const startedAt = Date.now();
  try {
    const ctx = await requireApiKey(request, 'contacts:read');
    const { limit } = parseListParams(request);
    const url = new URL(request.url);
    const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
    const tag = url.searchParams.get('tag');

    const db = getAdminDb();
    const snap = await db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('contacts')
      .get();

    let all = snap.docs.map((doc) => formatFirestoreContact(doc.id, doc.data()));

    if (search) {
      all = all.filter(
        (c) =>
          (c.name && c.name.toLowerCase().includes(search)) ||
          (c.phone && c.phone.toLowerCase().includes(search))
      );
    }

    if (tag) {
      all = all.filter((c) =>
        c.tags.some((t: any) => t.id === tag || t.name.toLowerCase() === tag.toLowerCase())
      );
    }

    all.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    const { items, nextCursor } = buildPage(all.slice(0, limit + 1), limit);

    logApiRequest({
      accountId: ctx.accountId,
      keyId: ctx.keyId,
      keyName: ctx.keyName,
      method: 'GET',
      endpoint: '/api/v1/contacts',
      status: 200,
      durationMs: Date.now() - startedAt,
    });

    return okList(items, nextCursor);
  } catch (err) {
    return toApiErrorResponse(err);
  }
}

export async function POST(request: Request) {
  const startedAt = Date.now();
  try {
    const ctx = await requireApiKey(request, 'contacts:write');

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object') {
      return fail('bad_request', 'Request body must be a JSON object', 400);
    }

    const rawPhone = typeof body.phone === 'string' ? body.phone.trim() : '';
    if (!rawPhone) {
      return fail('bad_request', "'phone' is required", 400);
    }

    const sanitized = sanitizePhoneForMeta(rawPhone);
    if (!isValidE164(sanitized)) {
      return fail(
        'bad_request',
        "'phone' must be a valid phone number in E.164 format (e.g. +919876543210)",
        400
      );
    }

    const db = getAdminDb();
    const contactsRef = db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('contacts');

    const cleanDigits = normalizePhone(sanitized);
    let contactId = `c_${cleanDigits}`;
    let created = false;

    const directDoc = await contactsRef.doc(contactId).get();
    let existingData: Record<string, any> | null = directDoc.exists
      ? directDoc.data() || null
      : null;

    if (!existingData) {
      const snap = await contactsRef.limit(500).get();
      const matched = snap.docs.find((d) => {
        const p = d.data()?.phone;
        return typeof p === 'string' && phonesMatch(p, sanitized);
      });
      if (matched) {
        contactId = matched.id;
        existingData = matched.data();
      }
    }

    const nowIso = new Date().toISOString();
    const tags = Array.isArray(body.tags)
      ? body.tags.filter((t): t is string => typeof t === 'string')
      : existingData?.tags || [];

    const record = cleanForFirestore({
      id: contactId,
      account_id: ctx.accountId,
      accountId: ctx.accountId,
      phone: sanitized,
      name:
        typeof body.name === 'string' && body.name.trim()
          ? body.name.trim()
          : existingData?.name || sanitized,
      email:
        typeof body.email === 'string'
          ? body.email
          : existingData?.email ?? null,
      company:
        typeof body.company === 'string'
          ? body.company
          : existingData?.company ?? null,
      tags,
      source: existingData?.source || 'external_api',
      created_at: existingData?.created_at || existingData?.createdAt || nowIso,
      createdAt: existingData?.createdAt || existingData?.created_at || nowIso,
      updated_at: nowIso,
      updatedAt: nowIso,
    });

    if (!existingData) created = true;

    await contactsRef.doc(contactId).set(record, { merge: true });

    logApiRequest({
      accountId: ctx.accountId,
      keyId: ctx.keyId,
      keyName: ctx.keyName,
      method: 'POST',
      endpoint: '/api/v1/contacts',
      status: created ? 201 : 200,
      to: sanitized,
      durationMs: Date.now() - startedAt,
    });

    return ok(formatFirestoreContact(contactId, record), created ? 201 : 200);
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
