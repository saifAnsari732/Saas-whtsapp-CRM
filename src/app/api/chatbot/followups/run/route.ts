import { NextResponse } from 'next/server';
import { runPendingFollowUps } from '@/lib/chatbot/followup-runner';
import { getAccountContext } from '@/lib/firebase/auth-helper';
import { ChatbotChannel } from '@/lib/chatbot/types';

export async function POST(req: Request) {
  try {
    const accCtx = await getAccountContext(req as any).catch(() => null);
    const { searchParams } = new URL(req.url);
    const channelParam = searchParams.get('channel') as ChatbotChannel | null;
    const channel = channelParam === 'cloud_api' || channelParam === 'coexistence' ? channelParam : undefined;

    let bodyData: any = {};
    try {
      bodyData = await req.json();
    } catch {}

    const accountId = bodyData?.accountId || accCtx?.accountId || undefined;
    const finalChannel = bodyData?.channel || channel;

    const result = await runPendingFollowUps({
      accountId,
      channel: finalChannel,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function GET(req: Request) {
  try {
    const accCtx = await getAccountContext(req as any).catch(() => null);
    const { searchParams } = new URL(req.url);
    const channelParam = searchParams.get('channel') as ChatbotChannel | null;
    const channel = channelParam === 'cloud_api' || channelParam === 'coexistence' ? channelParam : undefined;
    const accountId = searchParams.get('accountId') || accCtx?.accountId || undefined;

    const result = await runPendingFollowUps({
      accountId,
      channel,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
