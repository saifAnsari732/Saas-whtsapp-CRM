// ============================================================
// GET  /api/v1/webhooks — list webhook endpoints (scope: webhooks:manage)
// POST /api/v1/webhooks — register an endpoint    (scope: webhooks:manage)
// Backed by Firebase Firestore: `accounts/{accountId}/webhook_endpoints`
// ============================================================

import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import { requireApiKey } from '@/lib/auth/api-context';
import { ok, okList, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { encrypt } from '@/lib/whatsapp/encryption';
import { normalizeEvents } from '@/lib/webhooks/events';
import {
  serializeWebhookEndpoint,
  generateWebhookSecret,
  normalizeWebhookUrl,
} from '@/lib/webhooks/endpoints';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'webhooks:manage');
    const db = getAdminDb();

    const snap = await db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('webhook_endpoints')
      .get();

    const rows = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    rows.sort((a: any, b: any) => {
      const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return tB - tA;
    });

    return okList(
      rows.map((r) => serializeWebhookEndpoint(r as Record<string, unknown>)),
      null
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireApiKey(request, 'webhooks:manage');

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object') {
      return fail('bad_request', 'Request body must be a JSON object', 400);
    }

    const url = normalizeWebhookUrl(body.url);
    if (!url) {
      return fail('bad_request', "'url' must be a valid https:// URL", 400);
    }

    const events = normalizeEvents(body.events);
    if (!events) {
      return fail(
        'bad_request',
        "'events' must be a non-empty array of known event names",
        400
      );
    }

    const secret = generateWebhookSecret();
    const encryptedSecret = (() => {
      try {
        return encrypt(secret);
      } catch {
        return secret;
      }
    })();

    const id = `wh_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();

    const record = cleanForFirestore({
      id,
      account_id: ctx.accountId,
      created_by: ctx.createdBy,
      url,
      secret: encryptedSecret,
      events,
      is_active: true,
      failure_count: 0,
      last_delivery_at: null,
      created_at: nowIso,
      updated_at: nowIso,
    });

    const db = getAdminDb();
    await db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('webhook_endpoints')
      .doc(id)
      .set(record);

    return ok(
      { ...serializeWebhookEndpoint(record as Record<string, unknown>), secret },
      201
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
