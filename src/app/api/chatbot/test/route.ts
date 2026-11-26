import { NextResponse } from 'next/server';
import { getAccountContext } from '@/lib/firebase/auth-helper';
import { processIncomingMessage } from '@/lib/chatbot/processor';

export async function POST(req: Request) {
  try {
    const accCtx = await getAccountContext(req as any);
    if (!accCtx?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accountId = accCtx.accountId || accCtx.user.uid;
    const { message, contactName } = await req.json();

    if (!message || typeof message !== 'string') {
      return NextResponse.json({ error: 'Message text is required' }, { status: 400 });
    }

    const result = await processIncomingMessage({
      accountId,
      userId: accCtx.user.uid,
      senderJid: '919876543210@s.whatsapp.net',
      messageText: message,
      senderName: contactName || 'Customer',
    });

    return NextResponse.json({
      success: true,
      reply: result.replyText || 'No auto-reply matched your message.',
      source: result.source || 'none',
      ruleMatched: result.ruleMatched || null,
      delayMs: result.delayMs,
    });
  } catch (error: any) {
    console.error('Failed to test chatbot:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
