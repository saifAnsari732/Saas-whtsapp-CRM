import { getCoexistenceUser } from '@/lib/whatsapp/coexistence-auth';
import { NextResponse } from 'next/server';
import { getAdminDb, cleanForFirestore } from '@/lib/firebase/admin';

export async function GET(req: Request) {
  try {
    const { accountId } = await getCoexistenceUser(req);
    const db = getAdminDb();

    const doc = await db.collection('accounts').doc(accountId).collection('baileys_settings').doc('default').get();
    const settings = doc.exists ? doc.data() : { auto_reply_enabled: false, auto_reply_text: '' };

    return NextResponse.json({ settings });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const { userId, accountId } = await getCoexistenceUser(req);
    const db = getAdminDb();
    const { auto_reply_enabled, auto_reply_text } = await req.json();

    const data = cleanForFirestore({
      account_id: accountId,
      user_id: userId,
      auto_reply_enabled,
      auto_reply_text,
      updated_at: new Date().toISOString()
    });

    await db.collection('accounts').doc(accountId).collection('baileys_settings').doc('default').set(data, { merge: true });

    return NextResponse.json({ success: true, settings: data });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
