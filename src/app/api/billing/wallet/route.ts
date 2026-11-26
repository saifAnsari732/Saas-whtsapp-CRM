import { NextResponse } from 'next/server';
import { getAccountContext } from '@/lib/firebase/auth-helper';
import { getAdminDb } from '@/lib/firebase/admin';

export async function GET(request: Request) {
  try {
    const accCtx = await getAccountContext(request as any);
    if (!accCtx?.user || !accCtx.accountId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const accountId = accCtx.accountId;
    const db = getAdminDb();

    const walletRef = db.collection('accounts').doc(accountId).collection('wallet').doc('data');
    const walletDoc = await walletRef.get();

    let wallet = walletDoc.exists ? walletDoc.data() : null;
    if (!wallet) {
      wallet = {
        account_id: accountId,
        balance: 0.00,
        low_balance_alert: 100.00,
        currency: 'INR',
        updated_at: new Date().toISOString()
      };
      await walletRef.set(wallet);
    }

    const txSnap = await db
      .collection('accounts')
      .doc(accountId)
      .collection('wallet_transactions')
      .orderBy('created_at', 'desc')
      .limit(50)
      .get()
      .catch(() => ({ docs: [] } as any));

    const transactions = txSnap.docs.map((d: any) => ({ id: d.id, ...d.data() }));

    return NextResponse.json({
      success: true,
      wallet,
      transactions
    });
  } catch (error: any) {
    console.error('Wallet GET Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const accCtx = await getAccountContext(request as any);
    if (!accCtx?.user || !accCtx.accountId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { low_balance_alert } = body;

    if (low_balance_alert === undefined || isNaN(Number(low_balance_alert))) {
      return NextResponse.json({ error: 'Invalid alert value' }, { status: 400 });
    }

    const db = getAdminDb();
    const walletRef = db.collection('accounts').doc(accCtx.accountId).collection('wallet').doc('data');
    await walletRef.set({ low_balance_alert: Number(low_balance_alert), updated_at: new Date().toISOString() }, { merge: true });

    const updatedDoc = await walletRef.get();
    return NextResponse.json({ success: true, wallet: updatedDoc.data() });
  } catch (error: any) {
    console.error('Wallet PATCH Error:', error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
