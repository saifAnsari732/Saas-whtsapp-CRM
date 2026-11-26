import { NextRequest } from 'next/server';
import { getCoexistenceUser } from '@/lib/whatsapp/coexistence-auth';
import { coexistenceBus, type RealtimeMessagePayload } from '@/lib/whatsapp/coexistence-bus';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * Real-time SSE Stream for Coexistence WhatsApp conversations.
 * Delivers instant message notifications, chat updates & status without client polling delay.
 */
export async function GET(req: NextRequest) {
  try {
    const { userId, accountId } = await getCoexistenceUser(req as any);
    const url = new URL(req.url);
    const targetJid = url.searchParams.get('jid');

    const encoder = new TextEncoder();

    const stream = new ReadableStream({
      start(controller) {
        // Send initial connected event
        controller.enqueue(encoder.encode(`event: connected\ndata: ${JSON.stringify({ status: 'connected', userId, accountId })}\n\n`));

        // Heartbeat timer to keep connection alive across reverse proxies
        const heartbeat = setInterval(() => {
          try {
            controller.enqueue(encoder.encode(': heartbeat\n\n'));
          } catch {
            clearInterval(heartbeat);
          }
        }, 15000);

        // Listener for new messages
        const messageHandler = (payload: RealtimeMessagePayload) => {
          try {
            // Filter by target JID if client specified one
            if (targetJid && payload.jid !== targetJid) {
              const cleanA = targetJid.split('@')[0].replace(/\D/g, '');
              const cleanB = payload.jid.split('@')[0].replace(/\D/g, '');
              const isMatch = cleanA === cleanB || cleanA.endsWith(cleanB) || cleanB.endsWith(cleanA);
              if (!isMatch) return;
            }

            controller.enqueue(
              encoder.encode(`event: message\ndata: ${JSON.stringify(payload)}\n\n`)
            );
          } catch (err) {
            console.warn('[SSE] Delivery error:', err);
          }
        };

        coexistenceBus.on('new_message', messageHandler);

        req.signal.addEventListener('abort', () => {
          clearInterval(heartbeat);
          coexistenceBus.off('new_message', messageHandler);
          try {
            controller.close();
          } catch {}
        });
      },
    });

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
      },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' },
    });
  }
}
