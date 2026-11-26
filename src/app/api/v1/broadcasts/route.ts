// ============================================================
// POST /api/v1/broadcasts — launch a template broadcast from an
// external backend (scope: broadcasts:send), persisted in Firestore!
// ============================================================

import { after } from 'next/server';
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import { requireApiKey, type ApiKeyContext } from '@/lib/auth/api-context';
import { logApiRequest } from '@/lib/api-keys/store';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { getWhatsAppConfigForAccount } from '@/lib/whatsapp/get-config';
import { sendTemplateMessage } from '@/lib/whatsapp/meta-api';
import {
  sanitizePhoneForMeta,
  isValidE164,
  normalizePhone,
  phoneVariants,
  isRecipientNotAllowedError,
} from '@/lib/whatsapp/phone-utils';
import { isMessageTemplate } from '@/lib/whatsapp/template-row-guard';
import type { MessageTemplate } from '@/types';

export const maxDuration = 60;
export const dynamic = 'force-dynamic';

const MAX_RECIPIENTS = 1000;

export async function POST(request: Request) {
  const startedAt = Date.now();
  let ctx: ApiKeyContext | null = null;

  try {
    ctx = await requireApiKey(request, 'broadcasts:send');

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object') {
      return fail('bad_request', 'Request body must be a JSON object', 400);
    }

    const templateName =
      typeof body.template_name === 'string' ? body.template_name.trim() : '';
    const templateLanguage =
      typeof body.template_language === 'string' && body.template_language.trim()
        ? body.template_language.trim()
        : 'en_US';
    const recipients = Array.isArray(body.recipients) ? body.recipients : [];

    if (!templateName) {
      return fail('bad_request', "'template_name' is required", 400);
    }
    if (recipients.length === 0) {
      return fail(
        'bad_request',
        "'recipients' must be a non-empty array of { to, params? }",
        400
      );
    }
    if (recipients.length > MAX_RECIPIENTS) {
      return fail(
        'bad_request',
        `A broadcast is capped at ${MAX_RECIPIENTS} recipients per request`,
        400
      );
    }

    const config = await getWhatsAppConfigForAccount(ctx.accountId);
    if (!config || !config.decrypted_access_token) {
      return fail(
        'whatsapp_not_configured',
        'WhatsApp Cloud API is not configured for this account. Set up Cloud API in Settings first.',
        400
      );
    }

    const db = getAdminDb();
    const acctRef = db.collection('accounts').doc(ctx.accountId);

    // Resolve template row from Firestore if present
    let templateRow: MessageTemplate | null = null;
    const tmplSnap = await acctRef
      .collection('templates')
      .where('name', '==', templateName)
      .limit(5)
      .get();
    const tmplDoc =
      tmplSnap.docs.find(
        (d) => (d.data()?.language || 'en_US') === templateLanguage
      ) || tmplSnap.docs[0];
    if (tmplDoc) {
      const raw = { id: tmplDoc.id, ...tmplDoc.data() };
      if (isMessageTemplate(raw)) templateRow = raw;
    }

    // Validate & dedupe recipients
    const validList: { contactId: string; phone: string; params: string[]; name?: string }[] = [];
    const seenPhones = new Set<string>();
    let rejected = 0;

    for (const r of recipients) {
      const rawTo = typeof r?.to === 'string' ? r.to : '';
      const sanitized = sanitizePhoneForMeta(rawTo);
      if (!isValidE164(sanitized)) {
        rejected++;
        continue;
      }
      const cleanDigits = normalizePhone(sanitized);
      if (seenPhones.has(cleanDigits)) continue;
      seenPhones.add(cleanDigits);

      validList.push({
        contactId: `c_${cleanDigits}`,
        phone: sanitized,
        name: typeof r?.name === 'string' ? r.name : undefined,
        params: Array.isArray(r?.params)
          ? r.params.map((p: unknown) => String(p ?? ''))
          : [],
      });
    }

    if (validList.length === 0) {
      return fail(
        'bad_request',
        'No recipients had a valid E.164 phone number',
        400
      );
    }

    const broadcastId = `bc_api_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const nowIso = new Date().toISOString();
    const broadcastName =
      typeof body.name === 'string' && body.name.trim()
        ? body.name.trim()
        : `API Campaign (${templateName})`;

    const bcastRecord = cleanForFirestore({
      id: broadcastId,
      broadcast_id: broadcastId,
      account_id: ctx.accountId,
      accountId: ctx.accountId,
      name: broadcastName,
      template_name: templateName,
      template_language: templateLanguage,
      status: 'sending',
      source: 'external_api',
      total_recipients: validList.length,
      sent_count: 0,
      delivered_count: 0,
      read_count: 0,
      replied_count: 0,
      failed_count: 0,
      created_at: nowIso,
      updated_at: nowIso,
    });

    await Promise.all([
      acctRef.collection('broadcasts').doc(broadcastId).set(bcastRecord),
      db.collection('broadcasts').doc(broadcastId).set(bcastRecord),
    ]);

    const accountId = ctx.accountId;

    // Deliver asynchronously so HTTP caller gets instant 202 response
    after(async () => {
      let sentCount = 0;
      let failedCount = 0;

      for (const rec of validList) {
        const recId = `rec_${rec.contactId}`;
        // Ensure contact exists in CRM
        await acctRef
          .collection('contacts')
          .doc(rec.contactId)
          .set(
            cleanForFirestore({
              id: rec.contactId,
              account_id: accountId,
              accountId,
              phone: rec.phone,
              name: rec.name || rec.phone,
              updatedAt: nowIso,
              updated_at: nowIso,
            }),
            { merge: true }
          )
          .catch(() => {});

        let sentWaId: string | null = null;
        let lastErr: string | null = null;

        for (const variant of phoneVariants(rec.phone)) {
          try {
            const res = await sendTemplateMessage({
              phoneNumberId: config.phone_number_id,
              accessToken: config.decrypted_access_token,
              to: variant,
              templateName,
              language: templateLanguage,
              template: templateRow ?? undefined,
              params: rec.params,
            });
            sentWaId = res.messageId;
            lastErr = null;
            break;
          } catch (e: any) {
            lastErr = e?.message || 'Send error';
            if (!isRecipientNotAllowedError(lastErr || '')) break;
          }
        }

        const stampIso = new Date().toISOString();
        if (sentWaId) {
          sentCount++;
          await Promise.allSettled([
            acctRef
              .collection('broadcasts')
              .doc(broadcastId)
              .collection('recipients')
              .doc(recId)
              .set(
                cleanForFirestore({
                  id: recId,
                  broadcast_id: broadcastId,
                  contact_id: rec.contactId,
                  phone: rec.phone,
                  status: 'sent',
                  sent_at: stampIso,
                  whatsapp_message_id: sentWaId,
                })
              ),
            db
              .collection('whatsapp_message_lookups')
              .doc(sentWaId)
              .set({
                account_id: accountId,
                broadcast_id: broadcastId,
                recipient_id: recId,
                created_at: stampIso,
              }),
          ]);
        } else {
          failedCount++;
          await acctRef
            .collection('broadcasts')
            .doc(broadcastId)
            .collection('recipients')
            .doc(recId)
            .set(
              cleanForFirestore({
                id: recId,
                broadcast_id: broadcastId,
                contact_id: rec.contactId,
                phone: rec.phone,
                status: 'failed',
                error_message: lastErr || 'Delivery failed',
              })
            )
            .catch(() => {});
        }
      }

      const finalStatus = sentCount > 0 ? 'sent' : 'failed';
      const finalUpdate = cleanForFirestore({
        status: finalStatus,
        sent_count: sentCount,
        failed_count: failedCount,
        updated_at: new Date().toISOString(),
      });
      await Promise.allSettled([
        acctRef.collection('broadcasts').doc(broadcastId).set(finalUpdate, { merge: true }),
        db.collection('broadcasts').doc(broadcastId).set(finalUpdate, { merge: true }),
      ]);
    });

    logApiRequest({
      accountId: ctx.accountId,
      keyId: ctx.keyId,
      keyName: ctx.keyName,
      method: 'POST',
      endpoint: '/api/v1/broadcasts',
      status: 202,
      messageType: `template:${templateName} (${validList.length})`,
      durationMs: Date.now() - startedAt,
    });

    return ok(
      {
        broadcast_id: broadcastId,
        status: 'sending',
        total_recipients: validList.length,
        accepted: validList.length,
        rejected,
      },
      202
    );
  } catch (err) {
    return toApiErrorResponse(err);
  }
}
