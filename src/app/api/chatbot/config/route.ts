import { NextResponse } from 'next/server';
import { getAccountContext } from '@/lib/firebase/auth-helper';
import { getChatbotConfig, saveChatbotConfig, getFollowUpQueue } from '@/lib/chatbot/storage';
import { ChatbotChannel } from '@/lib/chatbot/types';

export async function GET(req: Request) {
  try {
    const accCtx = await getAccountContext(req as any);
    if (!accCtx?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const rawChannel = searchParams.get('channel');
    const channel: ChatbotChannel = rawChannel === 'cloud_api' ? 'cloud_api' : 'coexistence';

    const accountId = accCtx.accountId || accCtx.user.uid;
    const userId = accCtx.user.uid;
    const config = await getChatbotConfig(accountId, userId, channel);
    const queue = await getFollowUpQueue(accountId, channel);

    return NextResponse.json({
      success: true,
      channel,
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

    const channel: ChatbotChannel = body.channel === 'cloud_api' ? 'cloud_api' : 'coexistence';
    const updated = await saveChatbotConfig(accountId, userId, body, channel);

    return NextResponse.json({
      success: true,
      channel,
      config: updated,
    });
  } catch (error: any) {
    console.error('Failed to save chatbot config:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
