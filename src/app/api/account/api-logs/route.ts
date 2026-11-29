// ============================================================
// GET /api/account/api-logs — Recent external API calls for
// this tenant account (`accounts/{accountId}/api_logs`).
// ============================================================

import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const ctx = await getCurrentAccount(request);
    const db = getAdminDb();

    const snap = await db
      .collection('accounts')
      .doc(ctx.accountId)
      .collection('api_logs')
      .limit(100)
      .get();

    const logs = snap.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    logs.sort((a: any, b: any) => {
      const tA = a.created_at ? new Date(a.created_at).getTime() : 0;
      const tB = b.created_at ? new Date(b.created_at).getTime() : 0;
      return tB - tA;
    });

    return NextResponse.json({ logs: logs.slice(0, 50) });
  } catch (err) {
    return toErrorResponse(err);
  }
}
