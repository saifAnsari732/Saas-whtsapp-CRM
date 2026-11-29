// ============================================================
// POST /api/v1/messages — External Developer API to send WhatsApp
// messages directly from any client backend (Node.js, Python, PHP,
// Java, ERP, Shopify, WooCommerce, OTP services, etc.).
//
// Connected 100% to the client's CRM workspace:
//   - Authenticates via `Authorization: Bearer wacrm_live_...` or `X-API-Key`
//   - Enforces `messages:send` scope, IP allowlist & rate limits
//   - Auto-creates/updates Contact & Conversation in client's Shared Inbox
//   - Supports Cloud API (approved templates, text, media, interactive)
//     AND optional QR Coexistence channel (`"channel": "auto"|"cloud_api"|"qr"`)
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
import type { InteractiveMessagePayload } from '@/lib/whatsapp/interactive';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const startedAt = Date.now();
  let ctx: ApiKeyContext | null = null;
  let targetPhone: string | null = null;
  let msgType: string | null = null;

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

    const type = typeof body.type === 'string' ? body.type : 'text';
    msgType = type;

    // Unpack optional `template` object OR flat `template_name` / `template_params` shorthand
    const template =
      body.template && typeof body.template === 'object'
        ? (body.template as Record<string, unknown>)
        : null;

    const resolvedTemplateName =
      typeof template?.name === 'string'
        ? template.name
        : typeof body.template_name === 'string'
          ? body.template_name
          : null;

    const resolvedTemplateLang =
      typeof template?.language === 'string'
        ? template.language
        : typeof body.template_language === 'string'
          ? body.template_language
          : 'en_US';

    const rawParams = template?.params ?? body.template_params;
    const templateParams = Array.isArray(rawParams)
      ? (rawParams as unknown[]).filter(
          (p): p is string => typeof p === 'string' || typeof p === 'number'
        ).map(String)
      : undefined;

    const templateMessageParams =
      rawParams && !Array.isArray(rawParams) && typeof rawParams === 'object'
        ? rawParams
        : undefined;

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
    void dispatchWebhookEvent(ctx.supabase, ctx.accountId, 'message.sent', {
      message_id: result.messageId,
      conversation_id: resolved.conversationId,
      contact_id: resolved.contactId,
      to,
      type,
      status: 'sent',
      timestamp: new Date().toISOString(),
    });

    return ok(
      {
        message_id: result.messageId,
        whatsapp_message_id: result.whatsappMessageId,
        conversation_id: resolved.conversationId,
        contact_id: resolved.contactId,
        contact_created: resolved.contactCreated,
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
