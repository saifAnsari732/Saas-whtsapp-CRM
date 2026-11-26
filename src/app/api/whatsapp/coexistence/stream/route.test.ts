import { describe, it, expect } from 'vitest';
import { GET } from '@/app/api/whatsapp/coexistence/stream/route';
import { emitCoexistenceMessage } from '@/lib/whatsapp/coexistence-bus';
import { NextRequest } from 'next/server';

describe('SSE Stream Route Integration', () => {
  it('should establish an SSE stream and output events on emission', async () => {
    const targetJid = '919876543210@s.whatsapp.net';
    const req = new NextRequest(`http://localhost:3000/api/whatsapp/coexistence/stream?jid=${encodeURIComponent(targetJid)}`);

    const res = await GET(req);
    expect(res.headers.get('Content-Type')).toBe('text/event-stream');
    expect(res.headers.get('Cache-Control')).toContain('no-cache');

    const reader = res.body?.getReader();
    expect(reader).toBeDefined();

    if (!reader) return;

    // Read initial connected event
    const firstChunk = await reader.read();
    const firstText = new TextDecoder().decode(firstChunk.value);
    expect(firstText).toContain('event: connected');

    // Emit a test message on bus
    const testMsgId = `TEST_${Date.now()}`;
    emitCoexistenceMessage({
      userId: 'test-user',
      jid: targetJid,
      message: {
        key: { id: testMsgId, remoteJid: targetJid },
        message: { conversation: 'Testing SSE Stream Delivery' },
      },
    });

    // Read incoming SSE event
    const secondChunk = await reader.read();
    const secondText = new TextDecoder().decode(secondChunk.value);
    expect(secondText).toContain('event: message');
    expect(secondText).toContain(testMsgId);
    expect(secondText).toContain('Testing SSE Stream Delivery');

    await reader.cancel();
  });
});
