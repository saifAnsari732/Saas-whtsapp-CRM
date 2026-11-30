import { beforeEach, describe, expect, it, vi } from 'vitest';

import { generateApiKey } from '@/lib/api-keys/keys';
import type { ApiKeyRow } from '@/lib/api-keys/store';
import { __resetRateLimitForTests } from '@/lib/rate-limit';

// Mock key lookup + audit logger
const findActiveKeyByHash = vi.fn<(hash: string) => Promise<ApiKeyRow | null>>();
const logApiRequest = vi.fn();
vi.mock('@/lib/api-keys/store', () => ({
  findActiveKeyByHash: (hash: string) => findActiveKeyByHash(hash),
  touchLastUsed: vi.fn(),
  logApiRequest: (entry: unknown) => logApiRequest(entry),
  getAccountName: vi.fn(async () => 'Acme Corp CRM'),
}));

vi.mock('@/lib/flows/admin-client', () => ({
  supabaseAdmin: () => ({}),
}));

const resolveConversationByPhone = vi.fn();
vi.mock('@/lib/whatsapp/resolve-conversation', () => ({
  resolveConversationByPhone: (...args: unknown[]) =>
    resolveConversationByPhone(...args),
}));

const sendMessageToConversation = vi.fn();
vi.mock('@/lib/whatsapp/send-message', async () => {
  const actual = await vi.importActual<typeof import('@/lib/whatsapp/send-message')>(
    '@/lib/whatsapp/send-message'
  );
  return {
    ...actual,
    sendMessageToConversation: (...args: unknown[]) =>
      sendMessageToConversation(...args),
  };
});

const { POST: sendV1Message } = await import('@/app/api/v1/messages/route');
const { GET: getV1Me } = await import('@/app/api/v1/me/route');

const LIVE_KEY = generateApiKey().plaintext;

function activeKeyRow(overrides: Partial<ApiKeyRow> = {}): ApiKeyRow {
  return {
    id: 'key_ext_1',
    account_id: 'acct_tenant_99',
    created_by: 'user_99',
    name: 'Shopify ERP Key',
    scopes: ['messages:send', 'messages:read'],
    allowed_ips: [],
    expires_at: null,
    revoked_at: null,
    ...overrides,
  };
}

beforeEach(() => {
  __resetRateLimitForTests();
  findActiveKeyByHash.mockReset();
  logApiRequest.mockReset();
  resolveConversationByPhone.mockReset();
  sendMessageToConversation.mockReset();
});

describe('External Developer API Gateway (/api/v1/messages & /api/v1/me)', () => {
  it('authenticates via X-API-Key header on /api/v1/me and returns workspace identity', async () => {
    findActiveKeyByHash.mockResolvedValue(activeKeyRow());

    const req = new Request('https://crm.example.com/api/v1/me', {
      headers: { 'X-API-Key': LIVE_KEY },
    });
    const res = await getV1Me(req);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data.account).toEqual({
      id: 'acct_tenant_99',
      name: 'Acme Corp CRM',
    });
    expect(json.data.key.scopes).toContain('messages:send');
  });

  it('blocks requests from unauthorized IPs when allowed_ips is configured on the key', async () => {
    findActiveKeyByHash.mockResolvedValue(
      activeKeyRow({ allowed_ips: ['203.0.113.10'] })
    );

    const req = new Request('https://crm.example.com/api/v1/messages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LIVE_KEY}`,
        'x-forwarded-for': '198.51.100.77',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ to: '+919876543210', type: 'text', text: 'Hi' }),
    });

    const res = await sendV1Message(req);
    const json = await res.json();

    expect(res.status).toBe(403);
    expect(json.error.code).toBe('forbidden');
    expect(sendMessageToConversation).not.toHaveBeenCalled();
  });

  it('allows requests from an allowlisted IP and dispatches + syncs message to CRM', async () => {
    findActiveKeyByHash.mockResolvedValue(
      activeKeyRow({ allowed_ips: ['203.0.113.10'] })
    );
    resolveConversationByPhone.mockResolvedValue({
      conversationId: 'conv_c_919876543210',
      contactId: 'c_919876543210',
      contactCreated: true,
    });
    sendMessageToConversation.mockResolvedValue({
      messageId: 'msg_fs_101',
      whatsappMessageId: 'wamid.HBgMOTE5ODc2NTQzMjEw',
    });

    const req = new Request('https://crm.example.com/api/v1/messages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LIVE_KEY}`,
        'x-forwarded-for': '203.0.113.10',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: '+919876543210',
        name: 'Rahul Verma',
        type: 'template',
        template: {
          name: 'order_status_update',
          language: 'en_US',
          params: ['Rahul', 'ORD-5501'],
        },
      }),
    });

    const res = await sendV1Message(req);
    const json = await res.json();

    expect(res.status).toBe(201);
    expect(json.data).toEqual({
      message_id: 'msg_fs_101',
      whatsapp_message_id: 'wamid.HBgMOTE5ODc2NTQzMjEw',
      conversation_id: 'conv_c_919876543210',
      contact_id: 'c_919876543210',
      contact_created: true,
      channel: 'cloud_api',
      status: 'sent',
    });

    expect(sendMessageToConversation).toHaveBeenCalledWith(
      expect.anything(),
      'acct_tenant_99',
      expect.objectContaining({
        conversationId: 'conv_c_919876543210',
        messageType: 'template',
        templateName: 'order_status_update',
        templateLanguage: 'en_US',
        templateParams: ['Rahul', 'ORD-5501'],
      })
    );
    expect(logApiRequest).toHaveBeenCalledWith(
      expect.objectContaining({
        accountId: 'acct_tenant_99',
        keyId: 'key_ext_1',
        status: 201,
        to: '+919876543210',
      })
    );
  });

  it('rejects missing messages:send scope with 403 forbidden', async () => {
    findActiveKeyByHash.mockResolvedValue(
      activeKeyRow({ scopes: ['contacts:read'] })
    );

    const req = new Request('https://crm.example.com/api/v1/messages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LIVE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ to: '+919876543210', type: 'text', text: 'OTP 1234' }),
    });

    const res = await sendV1Message(req);
    expect(res.status).toBe(403);
  });

  it('binds otp_code directly to templateParams and copy_code button', async () => {
    findActiveKeyByHash.mockResolvedValue(activeKeyRow());
    resolveConversationByPhone.mockResolvedValue({
      conversationId: 'conv_otp_123',
      contactId: 'c_919876543210',
      contactCreated: false,
    });
    sendMessageToConversation.mockResolvedValue({
      messageId: 'msg_otp_999',
      whatsappMessageId: 'wamid.OTP999',
    });

    const req = new Request('https://crm.example.com/api/v1/messages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LIVE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: '+919876543210',
        type: 'template',
        template_name: 'otp_verification',
        otp_code: '849201',
      }),
    });

    const res = await sendV1Message(req);
    expect(res.status).toBe(201);
    expect(sendMessageToConversation).toHaveBeenCalledWith(
      expect.anything(),
      'acct_tenant_99',
      expect.objectContaining({
        templateName: 'otp_verification',
        templateParams: ['849201'],
        templateMessageParams: expect.objectContaining({
          body: ['849201'],
          buttonParams: { 0: '849201' },
        }),
      })
    );
  });

  it('blocks SQL injection and XSS payloads with 400 security_violation', async () => {
    findActiveKeyByHash.mockResolvedValue(activeKeyRow());

    const req = new Request('https://crm.example.com/api/v1/messages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LIVE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: '+919876543210',
        type: 'text',
        text: "hello'; DROP TABLE users; --",
      }),
    });

    const res = await sendV1Message(req);
    const json = await res.json();
    expect(res.status).toBe(400);
    expect(json.error.code).toBe('security_violation');
    expect(sendMessageToConversation).not.toHaveBeenCalled();
  });

  it('dispatches via Coexistence socket when channel is coexistence', async () => {
    findActiveKeyByHash.mockResolvedValue(activeKeyRow());
    resolveConversationByPhone.mockResolvedValue({
      conversationId: 'conv_coex_123',
      contactId: 'c_919876543210',
      contactCreated: false,
    });

    const mockCoexSendMessage = vi.fn().mockResolvedValue({ key: { id: 'msg_coex_1' } });
    global.waSockets = {
      acct_tenant_99: {
        user: { id: 'bot@s.whatsapp.net' },
        sendMessage: mockCoexSendMessage,
      } as any,
    };

    const req = new Request('https://crm.example.com/api/v1/messages', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${LIVE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: '+919876543210',
        type: 'text',
        text: 'Hello from Coexistence External API!',
        channel: 'coexistence',
      }),
    });

    const res = await sendV1Message(req);
    const json = await res.json();
    expect(res.status).toBe(201);
    expect(json.data.channel).toBe('coexistence');
    expect(mockCoexSendMessage).toHaveBeenCalledWith(
      '919876543210@s.whatsapp.net',
      { text: 'Hello from Coexistence External API!' }
    );
  });
});
