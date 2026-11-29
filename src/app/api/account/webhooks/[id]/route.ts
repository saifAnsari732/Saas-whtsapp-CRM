// ============================================================
// PATCH / DELETE / POST(test) on `/api/account/webhooks/[id]`
// ============================================================

import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import { requireRole, toErrorResponse } from '@/lib/auth/account';
import { decrypt } from '@/lib/whatsapp/encryption';
import { buildSignatureHeader } from '@/lib/webhooks/sign';
import { isDeliverableUrl } from '@/lib/webhooks/ssrf';
import { serializeWebhookEndpoint } from '@/lib/webhooks/endpoints';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin', request);
    const { id } = await params;

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: 'Invalid body' }, { status: 400 });
    }

    const db = getAdminDb();
    const ref = db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('webhook_endpoints')
      .doc(id);

    const existing = await ref.get();
    if (!existing.exists) {
      return NextResponse.json({ error: 'Webhook not found' }, { status: 404 });
    }

    const updates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof body.is_active === 'boolean') {
      updates.is_active = body.is_active;
      if (body.is_active) updates.failure_count = 0;
    }

    await ref.set(cleanForFirestore(updates), { merge: true });
    const updated = await ref.get();
    return NextResponse.json({
      webhook: serializeWebhookEndpoint({
        id: updated.id,
        ...updated.data(),
      } as Record<string, unknown>),
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin', request);
    const { id } = await params;

    const db = getAdminDb();
    const ref = db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('webhook_endpoints')
      .doc(id);

    const existing = await ref.get();
    if (!existing.exists) {
      return NextResponse.json({ error: 'Webhook not found' }, { status: 404 });
    }

    await ref.delete();
    return NextResponse.json({ success: true });
  } catch (err) {
    return toErrorResponse(err);
  }
}

/**
 * POST /api/account/webhooks/[id] — Send a live signed ping event
 * so the developer can verify their webhook receiver & HMAC signature!
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireRole('admin', request);
    const { id } = await params;

    const db = getAdminDb();
    const ref = db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('webhook_endpoints')
      .doc(id);

    const doc = await ref.get();
    if (!doc.exists) {
      return NextResponse.json({ error: 'Webhook not found' }, { status: 404 });
    }

    const row = doc.data()!;
    const url = row.url as string;

    if (!(await isDeliverableUrl(url))) {
      return NextResponse.json(
        { error: 'Target URL resolved to a non-public/private IP (blocked by SSRF guard)' },
        { status: 400 }
      );
    }

    const rawSecret = row.secret as string;
    const secret = rawSecret.startsWith('whsec_') ? rawSecret : decrypt(rawSecret);

    const payload = JSON.stringify({
      id: randomUUID(),
      event: 'message.received',
      occurred_at: new Date().toISOString(),
      account_id: ctx.accountId,
      test_ping: true,
      data: {
        conversation_id: 'conv_test_demo',
        contact_id: 'c_919876543210',
        whatsapp_message_id: 'wamid.TEST_PING_12345',
        content_type: 'text',
        text: 'Hello from ChatFlyr Webhook Test Ping!',
      },
    });
    const tsSeconds = Math.floor(Date.now() / 1000);

    const startedAt = Date.now();
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Wacrm-Event': 'message.received',
        'X-Wacrm-Webhook-Id': id,
        'X-Wacrm-Signature': buildSignatureHeader(payload, secret, tsSeconds),
      },
      body: payload,
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
    });

    const durationMs = Date.now() - startedAt;

    if (res.ok) {
      await ref.set(
        cleanForFirestore({
          last_delivery_at: new Date().toISOString(),
          failure_count: 0,
        }),
        { merge: true }
      );
    }

    return NextResponse.json({
      success: res.ok,
      status: res.status,
      durationMs,
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Test ping failed to reach target URL' },
      { status: 502 }
    );
  }
}
