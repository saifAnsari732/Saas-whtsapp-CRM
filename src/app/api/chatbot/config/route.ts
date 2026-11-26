import { NextResponse } from 'next/server';
import { getAccountContext } from '@/lib/firebase/auth-helper';
import { getChatbotConfig, saveChatbotConfig, getFollowUpQueue } from '@/lib/chatbot/storage';

export async function GET(req: Request) {
  try {
    const accCtx = await getAccountContext(req as any);
    if (!accCtx?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accountId = accCtx.accountId || accCtx.user.uid;
    const userId = accCtx.user.uid;
    const config = await getChatbotConfig(accountId, userId);
    const queue = getFollowUpQueue(accountId);

    return NextResponse.json({
      success: true,
      config,
      queue,
      stats: {
        totalFollowUpsQueued: queue.length,
        pendingFollowUps: queue.filter((q) => q.status === 'pending').length,
        sentFollowUps: queue.filter((q) => q.status === 'sent').length,
      }
    });
  } catch (error: any) {
    console.error('Failed to get chatbot config:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const accCtx = await getAccountContext(req as any);
    if (!accCtx?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accountId = accCtx.accountId || accCtx.user.uid;
    const userId = accCtx.user.uid;
    const body = await req.json();

    const updated = await saveChatbotConfig(accountId, userId, body);

    return NextResponse.json({
      success: true,
      config: updated,
    });
  } catch (error: any) {
    console.error('Failed to save chatbot config:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
