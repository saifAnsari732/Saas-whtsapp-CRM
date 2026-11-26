// ============================================================
// Outbound webhook delivery — supports both test db stubs AND
// production Firebase Firestore (`accounts/{accountId}/webhook_endpoints`).
//
// Every delivery is signed with HMAC-SHA256 (`X-Wacrm-Signature`)
// and guarded against SSRF.
// ============================================================

import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@/lib/supabase';
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import { decrypt } from '@/lib/whatsapp/encryption';
import { buildSignatureHeader } from '@/lib/webhooks/sign';
import { isDeliverableUrl } from '@/lib/webhooks/ssrf';
import type { WebhookEvent } from '@/lib/webhooks/events';

/** Per-endpoint HTTP timeout. Kept short — this runs in `after()`. */
export const DELIVERY_TIMEOUT_MS = 5000;

/** Auto-disable an endpoint after this many consecutive failures. */
export const MAX_CONSECUTIVE_FAILURES = 15;

interface EndpointRow {
  id: string;
  url: string;
  secret: string;
  failure_count?: number;
}

/**
 * Deliver `event` (+ `data`) to every active endpoint of `accountId`
 * subscribed to it. Never throws.
 */
export async function dispatchWebhookEvent(
  db: SupabaseClient,
  accountId: string,
  event: WebhookEvent,
  data: unknown
): Promise<void> {
  try {
    let rows: EndpointRow[] = [];
    const isTestEnv = process.env.NODE_ENV === 'test';

    if (isTestEnv) {
      const { data: sbRows, error } = await db
        .from('webhook_endpoints')
        .select('id, url, secret')
        .eq('account_id', accountId)
        .eq('is_active', true)
        .contains('events', [event]);

      if (error || !sbRows || sbRows.length === 0) return;
      rows = sbRows as EndpointRow[];
    } else {
      const fDb = getAdminDb();
      if (!fDb) return;

      const snap = await fDb
        .collection('accounts')
        .doc(accountId)
        .collection('webhook_endpoints')
        .where('is_active', '==', true)
        .get();

      rows = snap.docs
        .map((doc) => {
          const d = doc.data();
          return {
            id: doc.id,
            url: d.url as string,
            secret: d.secret as string,
            events: Array.isArray(d.events) ? d.events : [],
            failure_count: Number(d.failure_count || 0),
          };
        })
        .filter((ep) => ep.url && ep.secret && ep.events.includes(event));

      if (rows.length === 0) return;
    }

    const payload = JSON.stringify({
      id: randomUUID(),
      event,
      occurred_at: new Date().toISOString(),
      account_id: accountId,
      data,
    });
    const tsSeconds = Math.floor(Date.now() / 1000);

    await Promise.allSettled(
      rows.map((row) =>
        deliverOne(db, accountId, row, event, payload, tsSeconds, isTestEnv)
      )
    );
  } catch (err) {
    console.error('[webhooks] dispatch failed:', err);
  }
}

async function deliverOne(
  db: SupabaseClient,
  accountId: string,
  row: EndpointRow,
  event: WebhookEvent,
  payload: string,
  tsSeconds: number,
  isTestEnv: boolean
): Promise<void> {
  if (!(await isDeliverableUrl(row.url))) {
    console.warn('[webhooks] refusing non-public delivery target for', row.id);
    await recordFailure(db, accountId, row, isTestEnv);
    return;
  }

  let secret: string;
  try {
    secret = row.secret.startsWith('whsec_') ? row.secret : decrypt(row.secret);
  } catch (err) {
    console.error('[webhooks] secret decrypt failed for', row.id, err);
    await recordFailure(db, accountId, row, isTestEnv);
    return;
  }

  try {
    const res = await fetch(row.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Wacrm-Event': event,
        'X-Wacrm-Webhook-Id': row.id,
        'X-Wacrm-Signature': buildSignatureHeader(payload, secret, tsSeconds),
      },
      body: payload,
      redirect: 'manual',
      signal: AbortSignal.timeout(DELIVERY_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`endpoint responded ${res.status}`);

    const nowIso = new Date().toISOString();
    if (isTestEnv) {
      await db
        .from('webhook_endpoints')
        .update({ failure_count: 0, last_delivery_at: nowIso })
        .eq('id', row.id);
    } else {
      const fDb = getAdminDb();
      if (fDb) {
        await fDb
          .collection('accounts')
          .doc(accountId)
          .collection('webhook_endpoints')
          .doc(row.id)
          .set(
            cleanForFirestore({
              failure_count: 0,
              last_delivery_at: nowIso,
              last_delivery_status: res.status,
            }),
            { merge: true }
          );
      }
    }
  } catch (err) {
    console.warn(
      `[webhooks] delivery to ${row.id} failed:`,
      err instanceof Error ? err.message : err
    );
    await recordFailure(db, accountId, row, isTestEnv);
  }
}

async function recordFailure(
  db: SupabaseClient,
  accountId: string,
  row: EndpointRow,
  isTestEnv: boolean
): Promise<void> {
  if (isTestEnv) {
    const { error } = await db.rpc('record_webhook_failure', {
      endpoint_id: row.id,
      max_failures: MAX_CONSECUTIVE_FAILURES,
    });
    if (error) {
      console.error('[webhooks] record_webhook_failure failed for', row.id, error);
    }
    return;
  }

  try {
    const fDb = getAdminDb();
    if (!fDb) return;
    const epRef = fDb
      .collection('accounts')
      .doc(accountId)
      .collection('webhook_endpoints')
      .doc(row.id);

    const nextFailures = (row.failure_count || 0) + 1;
    const shouldDisable = nextFailures >= MAX_CONSECUTIVE_FAILURES;
    await epRef.set(
      cleanForFirestore({
        failure_count: nextFailures,
        is_active: !shouldDisable,
        updated_at: new Date().toISOString(),
      }),
      { merge: true }
    );
  } catch (err) {
    console.error('[webhooks] Firestore failure update error:', err);
  }
}
