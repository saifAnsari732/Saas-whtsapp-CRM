import { describe, it, expect, vi } from 'vitest';
import { coexistenceBus, emitCoexistenceMessage, type RealtimeMessagePayload } from '@/lib/whatsapp/coexistence-bus';

describe('Coexistence Realtime Event Bus & Streaming', () => {
  it('should emit and receive realtime messages instantaneously', async () => {
    const received: RealtimeMessagePayload[] = [];
    const testJid = '919876543210@s.whatsapp.net';

    const handler = (payload: RealtimeMessagePayload) => {
      received.push(payload);
    };

    coexistenceBus.on('new_message', handler);

    const testPayload: RealtimeMessagePayload = {
      userId: 'test-user-123',
      jid: testJid,
      message: {
        key: { id: 'MSG_123456', remoteJid: testJid, fromMe: false },
        message: { conversation: 'Hello, this is a real-time message test!' },
        messageTimestamp: Math.floor(Date.now() / 1000),
      },
      chatSummary: {
        id: testJid,
        name: 'Test Customer',
        lastMessage: 'Hello, this is a real-time message test!',
        conversationTimestamp: Math.floor(Date.now() / 1000),
        type: 'direct',
      },
    };

    emitCoexistenceMessage(testPayload);

    expect(received.length).toBe(1);
    expect(received[0].message.key.id).toBe('MSG_123456');
    expect(received[0].chatSummary?.lastMessage).toBe('Hello, this is a real-time message test!');

    coexistenceBus.off('new_message', handler);
  });

  it('should route target-specific chat events to dedicated JID channels', async () => {
    const targetJid = '919999988888@s.whatsapp.net';
    const otherJid = '917777766666@s.whatsapp.net';
    const targetMessages: RealtimeMessagePayload[] = [];

    const specificHandler = (payload: RealtimeMessagePayload) => {
      targetMessages.push(payload);
    };

    coexistenceBus.on(`chat:${targetJid}`, specificHandler);

    // Emit message for other JID
    emitCoexistenceMessage({
      userId: 'user-1',
      jid: otherJid,
      message: { key: { id: 'OTHER_MSG', remoteJid: otherJid } },
    });

    // Should NOT receive other JID message
    expect(targetMessages.length).toBe(0);

    // Emit message for target JID
    emitCoexistenceMessage({
      userId: 'user-1',
      jid: targetJid,
      message: { key: { id: 'TARGET_MSG', remoteJid: targetJid } },
    });

    // Should receive target JID message
    expect(targetMessages.length).toBe(1);
    expect(targetMessages[0].message.key.id).toBe('TARGET_MSG');

    coexistenceBus.off(`chat:${targetJid}`, specificHandler);
  });
});
