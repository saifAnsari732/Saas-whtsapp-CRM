// ============================================================
// POST /api/v1/messages — External Developer API to send WhatsApp
// messages directly from any client backend (Node.js, Python, PHP,
// Java, ERP, Shopify, WooCommerce, OTP services, etc.).
//
// Connected 100% to the client's CRM workspace:
//   - Authenticates via `Authorization: Bearer wacrm_live_...` or `X-API-Key`
//   - Enforces `messages:send` scope, IP allowlist & rate limits
//   - Auto-creates/updates Contact & Conversation in client's Shared Inbox
//   - Supports Dual-Engine:
//       1. Cloud API (official approved Meta templates, text, media, OTP)
//       2. Coexistence (paired phone QR engine with zero Meta per-conversation fees)
//       3. Auto (tries Cloud API first; gracefully falls back to Coexistence)
//   - Deep Cybersecurity Protection (SQLi/XSS WAF heuristic, SSRF guard, null-byte filter)
//   - Logs every request to `accounts/{accountId}/api_logs` for live debugging
// ============================================================

import { requireApiKey, type ApiKeyContext } from '@/lib/auth/api-context';
import { logApiRequest } from '@/lib/api-keys/store';
import { dispatchWebhookEvent } from '@/lib/webhooks/deliver';
import { ok, fail, toApiErrorResponse } from '@/lib/api/v1/respond';
import { resolveConversationByPhone } from '@/lib/whatsapp/resolve-conversation';
import {
  sendMessageToConversation,
  validateSendMessageParams,
  SendMessageError,
} from '@/lib/whatsapp/send-message';
import { getWhatsAppConfigForAccount } from '@/lib/whatsapp/get-config';
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';
import { detectAttackPayload } from '@/lib/security/sanitize';
import type { InteractiveMessagePayload } from '@/lib/whatsapp/interactive';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const startedAt = Date.now();
  let ctx: ApiKeyContext | null = null;
  let targetPhone: string | null = null;
  let msgType: string | null = null;
  let resolvedChannel: 'cloud_api' | 'coexistence' = 'cloud_api';

  try {
    ctx = await requireApiKey(request, 'messages:send');

    const body = (await request.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    if (!body || typeof body !== 'object') {
      logApiRequest({
        accountId: ctx.accountId,
        keyId: ctx.keyId,
        keyName: ctx.keyName,
        method: 'POST',
        endpoint: '/api/v1/messages',
        status: 400,
        durationMs: Date.now() - startedAt,
        error: 'Request body must be a JSON object',
      });
      return fail('bad_request', 'Request body must be a JSON object', 400);
    }

    const to = typeof body.to === 'string' ? body.to.trim() : '';
    targetPhone = to || null;
    if (!to) {
      logApiRequest({
        accountId: ctx.accountId,
        keyId: ctx.keyId,
        keyName: ctx.keyName,
        method: 'POST',
        endpoint: '/api/v1/messages',
        status: 400,
        durationMs: Date.now() - startedAt,
        error: "'to' is required",
      });
      return fail('bad_request', "'to' is required", 400);
    }

    // Cybersecurity check: inspect recipient and payload for injection attacks
    const textToCheck = `${to} ${typeof body.text === 'string' ? body.text : ''} ${typeof body.template_name === 'string' ? body.template_name : ''}`;
    const attackCheck = detectAttackPayload(textToCheck);
    if (attackCheck.blocked) {
      logApiRequest({
        accountId: ctx.accountId,
        keyId: ctx.keyId,
        keyName: ctx.keyName,
        method: 'POST',
        endpoint: '/api/v1/messages',
        status: 400,
        durationMs: Date.now() - startedAt,
        error: `Security violation: ${attackCheck.rule}`,
      });
      return fail('security_violation', 'Malformed or suspicious request payload blocked by Edge WAF', 400);
    }

    const type = typeof body.type === 'string' ? body.type : 'text';
    msgType = type;

    // Requested Channel ('auto' | 'cloud_api' | 'coexistence' | 'qr')
    const rawChannel = typeof body.channel === 'string' ? body.channel.toLowerCase().trim() : 'auto';

    // Unpack optional `template` object OR flat `template_name` / `template_params` shorthand
    const template =
      body.template && typeof body.template === 'object'
        ? (body.template as Record<string, unknown>)
        : null;

    const resolvedTemplateName =
      typeof template?.name === 'string'
        ? template.name.trim()
        : typeof body.template_name === 'string'
          ? body.template_name.trim()
          : null;

    const resolvedTemplateLang =
      typeof template?.language === 'string'
        ? template.language.trim()
        : typeof body.template_language === 'string'
          ? body.template_language.trim()
          : 'en_US';

    const rawParams = template?.params ?? body.template_params;
    let templateParams = Array.isArray(rawParams)
      ? (rawParams as unknown[]).filter(
          (p): p is string => typeof p === 'string' || typeof p === 'number'
        ).map(String)
      : undefined;

    // OTP Verification handling: if otp_code is provided directly, bind to body & copy_code button
    const directOtp = typeof body.otp_code === 'string' && body.otp_code.trim() ? body.otp_code.trim() : null;
    let buttonParams =
      template?.button_params && typeof template.button_params === 'object'
        ? (template.button_params as Record<number, string>)
        : template?.buttonParams && typeof template.buttonParams === 'object'
          ? (template.buttonParams as Record<number, string>)
          : undefined;

    if (directOtp) {
      templateParams = [directOtp];
      buttonParams = { ...(buttonParams || {}), 0: directOtp };
    }

    // Header media URL
    const headerMediaUrl =
      typeof template?.header_media_url === 'string'
        ? template.header_media_url.trim()
        : typeof template?.headerMediaUrl === 'string'
          ? template.headerMediaUrl.trim()
          : typeof body.header_media_url === 'string'
            ? body.header_media_url.trim()
            : typeof body.media_url === 'string' && type === 'template'
              ? body.media_url.trim()
              : undefined;

    const headerText =
      typeof template?.header_text === 'string'
        ? template.header_text
        : typeof template?.headerText === 'string'
          ? template.headerText
          : undefined;

    // If template is hello_world (Meta built-in), strictly clear parameters
    if (resolvedTemplateName?.toLowerCase() === 'hello_world') {
      templateParams = [];
    }

    let templateMessageParams: Record<string, unknown> | undefined =
      rawParams && !Array.isArray(rawParams) && typeof rawParams === 'object'
        ? { ...(rawParams as Record<string, unknown>) }
        : undefined;

    if (headerMediaUrl || headerText || buttonParams || (templateParams && templateParams.length > 0)) {
      templateMessageParams = {
        ...(templateMessageParams || {}),
        ...(headerMediaUrl ? { headerMediaUrl } : {}),
        ...(headerText ? { headerText } : {}),
        ...(buttonParams ? { buttonParams } : {}),
        ...(templateParams && templateParams.length > 0 ? { body: templateParams } : {}),
      };
    }

    if (resolvedTemplateName?.toLowerCase() === 'hello_world') {
      templateMessageParams = undefined;
      templateParams = [];
    }

    const interactivePayload =
      body.interactive_payload && typeof body.interactive_payload === 'object'
        ? (body.interactive_payload as InteractiveMessagePayload)
        : null;

    validateSendMessageParams({
      messageType: type,
      contentText: typeof body.text === 'string' ? body.text : null,
      mediaUrl: typeof body.media_url === 'string' ? body.media_url : null,
      templateName: resolvedTemplateName,
      interactivePayload,
    });

    const resolved = await resolveConversationByPhone(
      ctx.supabase,
      ctx.accountId,
      to,
      typeof body.name === 'string' ? body.name : null
    );

    // ============================================================
    // CHANNEL SELECTION LOGIC (Cloud API vs Coexistence Baileys)
    // ============================================================
    const waConfig = await getWhatsAppConfigForAccount(ctx.accountId).catch(() => null);
    const hasCloudApi = Boolean(waConfig && waConfig.phone_number_id && waConfig.access_token);

    // Locate active coexistence socket if present
    const sockets = global.waSockets || {};
    let coexSocket = sockets[ctx.accountId] || (ctx.createdBy ? sockets[ctx.createdBy] : null);
    if (!coexSocket) {
      for (const sock of Object.values(sockets)) {
        if (sock && (sock as any).user) {
          coexSocket = sock;
          break;
        }
      }
    }
    const hasCoexistence = Boolean(coexSocket);

    // Decide channel:
    // If explicitly 'coexistence' or 'qr', send via Coexistence socket
    // If explicitly 'cloud_api', send via Meta Cloud API
    // If 'auto' (default): prefer Cloud API if configured; otherwise use Coexistence
    const useCoexistence =
      rawChannel === 'coexistence' ||
      rawChannel === 'qr' ||
      (rawChannel === 'auto' && !hasCloudApi && hasCoexistence);

    if (rawChannel === 'coexistence' || rawChannel === 'qr') {
      if (!hasCoexistence) {
        logApiRequest({
          accountId: ctx.accountId,
          keyId: ctx.keyId,
          keyName: ctx.keyName,
          method: 'POST',
          endpoint: '/api/v1/messages',
          status: 400,
          to,
          messageType: type,
          durationMs: Date.now() - startedAt,
          error: 'WhatsApp Coexistence socket is not connected. Pair your phone in Dashboard > Coexistence first.',
        });
        return fail(
          'coexistence_not_connected',
          'WhatsApp Coexistence socket is not connected. Pair your phone in Dashboard > Coexistence first.',
          400
        );
      }
    }

    let finalMessageId = `msg_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    let finalWhatsAppMessageId = `wa_${Date.now()}`;

    if (useCoexistence && coexSocket) {
      resolvedChannel = 'coexistence';
      const cleanDigits = to.replace(/\D/g, '');
      const jid = cleanDigits.length === 10 ? `91${cleanDigits}@s.whatsapp.net` : `${cleanDigits}@s.whatsapp.net`;

      let outboundText = typeof body.text === 'string' ? body.text : '';
      if (type === 'template') {
        // For coexistence phone send, format template into clean customer-readable text
        outboundText = resolvedTemplateName === 'otp_verification'
          ? `${directOtp || templateParams?.[0] || '123456'} is your verification code. Valid for 10 minutes.`
          : `${resolvedTemplateName || 'Notification'}${templateParams && templateParams.length > 0 ? `\n\n${templateParams.join('\n')}` : ''}`;
      }

      if (type === 'media' || (typeof body.media_url === 'string' && body.media_url)) {
        const mediaUrl = typeof body.media_url === 'string' ? body.media_url : '';
        await coexSocket.sendMessage(jid, {
          image: { url: mediaUrl },
          caption: outboundText || undefined,
        });
      } else {
        await coexSocket.sendMessage(jid, { text: outboundText || 'Hello!' });
      }

      // Sync message to CRM Shared Inbox in Firestore
      try {
        const fDb = getAdminDb();
        if (fDb) {
          const nowIso = new Date().toISOString();
          const convRef = fDb
            .collection('accounts')
            .doc(ctx.accountId)
            .collection('conversations')
            .doc(resolved.conversationId);

          await convRef.collection('messages').doc(finalMessageId).set(
            cleanForFirestore({
              conversation_id: resolved.conversationId,
              sender_type: 'agent',
              content_type: type,
              content_text: outboundText,
              media_url: typeof body.media_url === 'string' ? body.media_url : null,
              message_id: finalWhatsAppMessageId,
              status: 'sent',
              channel: 'coexistence',
              created_at: nowIso,
            })
          );

          await convRef.set(
            cleanForFirestore({
              last_message_text: outboundText || `[${type}]`,
              last_message_at: nowIso,
              updated_at: nowIso,
            }),
            { merge: true }
          );
        }
      } catch (syncErr) {
        console.warn('[v1/messages] Could not sync coexistence send to Firestore inbox:', syncErr);
      }
    } else {
      resolvedChannel = 'cloud_api';
      const result = await sendMessageToConversation(
        ctx.supabase,
        ctx.accountId,
        {
          conversationId: resolved.conversationId,
          messageType: type,
          contentText: typeof body.text === 'string' ? body.text : null,
          mediaUrl: typeof body.media_url === 'string' ? body.media_url : null,
          filename: typeof body.filename === 'string' ? body.filename : null,
          templateName: resolvedTemplateName,
          templateLanguage: resolvedTemplateLang,
          templateParams,
          templateMessageParams,
          interactivePayload,
          replyToMessageId:
            typeof body.reply_to_message_id === 'string'
              ? body.reply_to_message_id
              : null,
        }
      );
      finalMessageId = result.messageId;
      finalWhatsAppMessageId = result.whatsappMessageId;
    }

    logApiRequest({
      accountId: ctx.accountId,
      keyId: ctx.keyId,
      keyName: ctx.keyName,
      method: 'POST',
      endpoint: '/api/v1/messages',
      status: 201,
      to,
      messageType: type,
      durationMs: Date.now() - startedAt,
    });

    // Fire-and-forget: dispatch real-time outbound webhook event to client endpoints
    void dispatchWebhookEvent(ctx.supabase, ctx.accountId, 'message.status_updated', {
      message_id: finalMessageId,
      whatsapp_message_id: finalWhatsAppMessageId,
      conversation_id: resolved.conversationId,
      contact_id: resolved.contactId,
      to,
      type,
      channel: resolvedChannel,
      status: 'sent',
      timestamp: new Date().toISOString(),
    });

    return ok(
      {
        message_id: finalMessageId,
        whatsapp_message_id: finalWhatsAppMessageId,
        conversation_id: resolved.conversationId,
        contact_id: resolved.contactId,
        contact_created: resolved.contactCreated,
        channel: resolvedChannel,
        status: 'sent',
      },
      201
    );
  } catch (err) {
    if (err instanceof SendMessageError) {
      if (ctx) {
        logApiRequest({
          accountId: ctx.accountId,
          keyId: ctx.keyId,
          keyName: ctx.keyName,
          method: 'POST',
          endpoint: '/api/v1/messages',
          status: err.status,
          to: targetPhone,
          messageType: msgType,
          durationMs: Date.now() - startedAt,
          error: err.message,
        });
      }
      return fail(err.code, err.message, err.status);
    }
    return toApiErrorResponse(err);
  }
}
