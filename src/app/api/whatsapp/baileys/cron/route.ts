import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';

export const maxDuration = 60;

export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const secret = url.searchParams.get('secret');
    if (secret !== process.env.CRON_SECRET && process.env.NODE_ENV === 'production') {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const now = new Date();
    const currentHHMM = now.getHours().toString().padStart(2, '0') + ':' + now.getMinutes().toString().padStart(2, '0');

    const db = getAdminDb();
    const snap = await db
      .collectionGroup('scheduled_group_messages')
      .where('is_active', '==', true)
      .where('schedule_time', '==', currentHHMM)
      .get()
      .catch(() => ({ docs: [] } as any));

    return NextResponse.json({
      success: true,
      message: `Checked schedules for ${currentHHMM}`,
      matched: snap.docs.length
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
