import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const conversationId = url.searchParams.get('conversationId');

    if (!conversationId) {
      return NextResponse.json({ reactions: [] });
    }

    const db = getAdminDb();
    const snap = await db
      .collectionGroup('reactions')
      .where('conversation_id', '==', conversationId)
      .limit(50)
      .get()
      .catch(() => ({ docs: [] } as any));

    const reactions = snap.docs.map((d: any) => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ reactions });
  } catch {
    return NextResponse.json({ reactions: [] });
  }
}
