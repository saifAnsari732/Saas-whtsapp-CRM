import { NextResponse } from 'next/server';
import { runPendingFollowUps } from '@/lib/chatbot/followup-runner';
import { getAccountContext } from '@/lib/firebase/auth-helper';
import { ChatbotChannel } from '@/lib/chatbot/types';

function isAuthorizedCron(req: Request): boolean {
  const cronSecret = process.env.CRON_SECRET;
  return Boolean(cronSecret && req.headers.get('authorization') === `Bearer ${cronSecret}`);
}

export async function POST(req: Request) {
  try {
    const isCron = isAuthorizedCron(req);
    const accCtx = isCron ? null : await getAccountContext(req as any).catch(() => null);
    if (!isCron && !accCtx?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const channelParam = searchParams.get('channel') as ChatbotChannel | null;
    const channel = channelParam === 'cloud_api' || channelParam === 'coexistence' ? channelParam : undefined;

    let bodyData: any = {};
    try {
      bodyData = await req.json();
    } catch {}

    const accountId = isCron
      ? bodyData?.accountId || undefined
      : accCtx!.accountId || accCtx!.user.uid;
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
    const isCron = isAuthorizedCron(req);
    const accCtx = isCron ? null : await getAccountContext(req as any).catch(() => null);
    if (!isCron && !accCtx?.user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const channelParam = searchParams.get('channel') as ChatbotChannel | null;
    const channel = channelParam === 'cloud_api' || channelParam === 'coexistence' ? channelParam : undefined;
    const accountId = isCron
      ? searchParams.get('accountId') || undefined
      : accCtx!.accountId || accCtx!.user.uid;

    const result = await runPendingFollowUps({
      accountId,
      channel,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
