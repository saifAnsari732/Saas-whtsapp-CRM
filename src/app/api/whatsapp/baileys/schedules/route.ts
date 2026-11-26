import { getCoexistenceUser } from '@/lib/whatsapp/coexistence-auth';
import { NextResponse } from 'next/server';
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';

export async function GET(req: Request) {
  try {
    const { accountId } = await getCoexistenceUser(req);
    const db = getAdminDb();

    const snap = await db
      .collection('accounts')
      .doc(accountId)
      .collection('scheduled_group_messages')
      .orderBy('created_at', 'desc')
      .get()
      .catch(() => ({ docs: [] } as any));

    const schedules = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ schedules });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { userId, accountId } = await getCoexistenceUser(req);
    const db = getAdminDb();
    const { group_jid, group_name, message_text, schedule_time } = await req.json();
    if (!group_jid || !message_text || !schedule_time) {
      return NextResponse.json({ error: 'group_jid, message_text, and schedule_time are required' }, { status: 400 });
    }

    const data = cleanForFirestore({
      account_id: accountId,
      user_id: userId,
      group_jid,
      group_name,
      message_text,
      schedule_time,
      is_active: true,
      created_at: new Date().toISOString(),
    });

    const docRef = await db.collection('accounts').doc(accountId).collection('scheduled_group_messages').add(data);
    return NextResponse.json({ success: true, schedule: { id: docRef.id, ...data } });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { accountId } = await getCoexistenceUser(req);
    const url = new URL(req.url);
    const id = url.searchParams.get('id');
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 });

    const db = getAdminDb();
    await db.collection('accounts').doc(accountId).collection('scheduled_group_messages').doc(id).delete();
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
