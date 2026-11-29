import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { getAdminDb } from '@/lib/firebase/admin';

function toIsoSafe(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val.toDate === 'function') return val.toDate().toISOString();
  if (typeof val._seconds === 'number') return new Date(val._seconds * 1000).toISOString();
  const d = new Date(val);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export async function GET(request: Request) {
  try {
    const ctx = await getCurrentAccount(request);
    const db = getAdminDb();

    const [ordersSnap, walletTxSnap, userDoc] = await Promise.all([
      db
        .collection('accounts')
        .doc(ctx.accountId)
        .collection('billing_orders')
        .limit(100)
        .get()
        .catch(() => ({ docs: [] } as any)),
      db
        .collection('accounts')
        .doc(ctx.accountId)
        .collection('wallet_transactions')
        .limit(50)
        .get()
        .catch(() => ({ docs: [] } as any)),
      db
        .collection('users')
        .doc(ctx.userId)
        .get()
        .catch(() => null),
    ]);

    const userData = userDoc?.data?.() || {};
    const customerName = ctx.account?.name || userData.name || userData.fullName || 'Customer';
    const customerEmail = userData.email || '';

    const orderTransactions = (ordersSnap.docs || []).map((doc: any) => {
      const d = doc.data() || {};
      const meta = d.metadata || {};
      const createdAt = toIsoSafe(d.createdAt || d.created_at);
      const totalRupees = Number(d.amount || 0) / 100;
      const gstRupees = Number(meta.gst_amount || 0) / 100;
      const discountRupees = Number(meta.discount_amount || 0) / 100;
      const subtotalRupees =
        meta.final_price !== undefined
          ? Number(meta.final_price) / 100
          : Math.max(0, totalRupees - gstRupees);

      const cycleLabel = meta.billing_cycle === 'yearly' ? 'Yearly' : 'Monthly';
      const planLabel = (d.planId || 'essential').toUpperCase();
      const description =
        d.type === 'wallet_topup'
          ? 'Wallet Top-up'
          : `Subscription: ${planLabel} (${cycleLabel})`;

      const status: 'success' | 'pending' | 'failed' =
        d.status === 'paid' ? 'success' : d.status === 'failed' ? 'failed' : 'pending';

      const datePart = createdAt.slice(0, 7).replace('-', '');
      const invoiceNumber = `INV-${datePart}-${doc.id.slice(0, 6).toUpperCase()}`;

      return {
        id: doc.id,
        amount: totalRupees,
        type: 'debit' as const,
        description,
        status,
        created_at: createdAt,
        invoiceNumber,
        orderId: d.orderId || doc.id,
        paymentId: d.paymentId || '',
        planId: d.planId || '',
        billingCycle: meta.billing_cycle || 'monthly',
        subtotal: subtotalRupees,
        discountAmount: discountRupees,
        gstAmount: gstRupees,
        couponCode: meta.coupon?.code || '',
        customerName,
        customerEmail,
      };
    });

    const walletTransactions = (walletTxSnap.docs || []).map((doc: any) => {
      const d = doc.data() || {};
      const createdAt = toIsoSafe(d.createdAt || d.created_at);
      const datePart = createdAt.slice(0, 7).replace('-', '');
      return {
        id: `wt_${doc.id}`,
        amount: Number(d.amount || 0),
        type: d.type === 'credit' ? ('credit' as const) : ('debit' as const),
        description: d.description || 'Wallet Transaction',
        status: 'success' as const,
        created_at: createdAt,
        invoiceNumber: d.type === 'credit' ? `INV-${datePart}-${doc.id.slice(0, 6).toUpperCase()}` : undefined,
        paymentId: d.referenceId || d.reference_id || '',
        customerName,
        customerEmail,
      };
    });

    // Combine and sort newest first
    const transactions = [...orderTransactions, ...walletTransactions].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    return NextResponse.json({
      success: true,
      transactions,
    });
  } catch (err) {
    return toErrorResponse(err);
  }
}
