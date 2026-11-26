// ============================================================
// GET    /api/v1/webhooks/{id} — read an endpoint   (webhooks:manage)
// PATCH  /api/v1/webhooks/{id} — update url/events/is_active
// DELETE /api/v1/webhooks/{id} — remove an endpoint
// Backed by Firebase Firestore: `accounts/{accountId}/webhook_endpoints/{id}`
// ============================================================

import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import { requireApiKey } from '@/lib/auth/api-context';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { normalizeEvents } from '@/lib/webhooks/events';
import {
  serializeWebhookEndpoint,
  normalizeWebhookUrl,
} from '@/lib/webhooks/endpoints';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'webhooks:manage');
    const { id } = await params;

    const db = getAdminDb();
    const doc = await db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('webhook_endpoints')
      .doc(id)
      .get();

    if (!doc.exists) return fail('not_found', 'Webhook not found', 404);

    return ok(
      serializeWebhookEndpoint({ id: doc.id, ...doc.data() } as Record<
        string,
        unknown
      >)
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'webhooks:manage');
    const { id } = await params;

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object') {
      return fail('bad_request', 'Request body must be a JSON object', 400);
    }

    const updates: Record<string, unknown> = {};

    if ('url' in body) {
      const url = normalizeWebhookUrl(body.url);
      if (!url) {
        return fail('bad_request', "'url' must be a valid https:// URL", 400);
      }
      updates.url = url;
    }

    if ('events' in body) {
      const events = normalizeEvents(body.events);
      if (!events) {
        return fail(
          'bad_request',
          "'events' must be a non-empty array of known event names",
          400
        );
      }
      updates.events = events;
    }

    if ('is_active' in body) {
      if (typeof body.is_active !== 'boolean') {
        return fail('bad_request', "'is_active' must be a boolean", 400);
      }
      updates.is_active = body.is_active;
      if (body.is_active === true) updates.failure_count = 0;
    }

    if (Object.keys(updates).length === 0) {
      return fail('bad_request', 'No updatable fields provided', 400);
    }

    const db = getAdminDb();
    const ref = db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('webhook_endpoints')
      .doc(id);

    const existing = await ref.get();
    if (!existing.exists) return fail('not_found', 'Webhook not found', 404);

    updates.updated_at = new Date().toISOString();
    await ref.set(cleanForFirestore(updates), { merge: true });

    const updated = await ref.get();
    return ok(
      serializeWebhookEndpoint({
        id: updated.id,
        ...updated.data(),
      } as Record<string, unknown>)
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireApiKey(request, 'webhooks:manage');
    const { id } = await params;

    const db = getAdminDb();
    const ref = db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('webhook_endpoints')
      .doc(id);

    const existing = await ref.get();
    if (!existing.exists) return fail('not_found', 'Webhook not found', 404);

    await ref.delete();
    return ok({ id, deleted: true });
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
