import { NextResponse } from 'next/server';
import { getAccountContext } from '@/lib/firebase/auth-helper';
import { getAdminDb } from '@/lib/firebase/admin';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const fbContext = await getAccountContext(request as any);
    const accountId = fbContext?.accountId;

    const db = getAdminDb();
    let query: any = db.collection('users');
    if (accountId) {
      query = query.where('accountId', '==', accountId);
    }

    const snap = await query.limit(100).get().catch(() => ({ docs: [] }));
    const profiles = snap.docs.map((d: any) => {
      const data = d.data();
      return {
        id: d.id,
        user_id: d.id,
        full_name: data.displayName || data.fullName || data.full_name || data.email,
        email: data.email,
        role: data.role || data.accountRole || 'agent',
        avatar_url: data.avatarUrl || data.avatar_url || null,
        account_id: data.accountId || data.account_id || accountId,
      };
    });

    return NextResponse.json({ profiles });
  } catch {
    return NextResponse.json({ profiles: [] });
  }
}
