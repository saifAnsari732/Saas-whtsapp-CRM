// ============================================================
// /api/account/webhooks — Dashboard management for outgoing
// webhook endpoints (backed by Firebase Firestore).
// ============================================================

import { NextResponse } from 'next/server';
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import {
  getCurrentAccount,
  requireRole,
  toErrorResponse,
} from '@/lib/auth/account';
import { encrypt } from '@/lib/whatsapp/encryption';
import { normalizeEvents } from '@/lib/webhooks/events';
import {
  serializeWebhookEndpoint,
  generateWebhookSecret,
  normalizeWebhookUrl,
} from '@/lib/webhooks/endpoints';
import {
  checkRateLimit,
  rateLimitResponse,
  RATE_LIMITS,
} from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const ctx = await getCurrentAccount(request);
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

    return NextResponse.json({
      webhooks: rows.map((r) =>
        serializeWebhookEndpoint(r as Record<string, unknown>)
      ),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function POST(request: Request) {
  try {
    const ctx = await requireRole('admin', request);

    const limit = checkRateLimit(
      `admin:webhookCreate:${ctx.userId}`,
      RATE_LIMITS.adminAction
    );
    if (!limit.success) return rateLimitResponse(limit);

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;

    const url = normalizeWebhookUrl(body?.url);
    if (!url) {
      return NextResponse.json(
        { error: 'URL must be a valid https:// endpoint' },
        { status: 400 }
      );
    }

    const events = normalizeEvents(body?.events);
    if (!events) {
      return NextResponse.json(
        { error: 'Select at least one valid event to subscribe to' },
        { status: 400 }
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
      created_by: ctx.userId,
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

    return NextResponse.json(
      {
        webhook: serializeWebhookEndpoint(record as Record<string, unknown>),
        secret,
      },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err);
  }
}
