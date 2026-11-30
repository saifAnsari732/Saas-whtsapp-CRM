import { NextResponse } from 'next/server';
import { getCurrentAccount, toErrorResponse } from '@/lib/auth/account';
import { getAdminDb } from '@/lib/firebase/admin';
import { generateInvoiceNumber } from '@/lib/billing/pricing-engine';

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
      const createdAt = toIsoSafe(d.paidAt || d.createdAt || d.created_at);
      const totalRupees = Number(d.amount || 0) / 100;
      const gstRupees = Number(meta.gst_amount || 0) / 100;
      const durationDiscountRupees = Number(meta.duration_discount_amount || 0) / 100;
      const couponDiscountRupees = Number(meta.coupon_discount_amount || 0) / 100;
      const discountRupees = Number(meta.discount_amount || 0) / 100;
      const grossRupees =
        meta.original_price !== undefined
          ? Number(meta.original_price) / 100
          : Math.max(0, totalRupees - gstRupees) + discountRupees;
      const subtotalRupees =
        meta.final_price !== undefined
          ? Number(meta.final_price) / 100
          : Math.max(0, totalRupees - gstRupees);

      const durationMonths =
        Number(meta.duration_months) || (meta.billing_cycle === 'yearly' ? 12 : 1);
      const durationLabel =
        meta.duration_label ||
        (durationMonths === 12
          ? '1 Year (12M)'
          : durationMonths === 1
            ? '1 Month'
            : `${durationMonths} Months`);

      const planLabel = (d.planName || d.planId || 'essential').toUpperCase();
      const description =
        d.type === 'wallet_topup'
          ? 'Wallet Top-up'
          : `Subscription: ${planLabel} (${durationLabel})`;

      const status: 'success' | 'pending' | 'failed' =
        d.status === 'paid' ? 'success' : d.status === 'failed' ? 'failed' : 'pending';

      const invoiceNumber =
        d.invoiceNumber || generateInvoiceNumber(d.orderId || doc.id, new Date(createdAt));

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
        planName: d.planName || planLabel,
        billingCycle: meta.billing_cycle || 'monthly',
        durationMonths,
        durationLabel,
        durationDiscountPercent: Number(meta.duration_discount_percent || 0),
        durationDiscountAmount: durationDiscountRupees,
        couponDiscountAmount: couponDiscountRupees,
        grossAmount: grossRupees,
        subtotal: subtotalRupees,
        discountAmount: discountRupees,
        gstAmount: gstRupees,
        couponCode: meta.coupon?.code || '',
        periodStart: d.periodStart || null,
        periodEnd: d.periodEnd || null,
        customerName: d.customerName || customerName,
        customerEmail: d.customerEmail || customerEmail,
      };
    });

    const walletTransactions = (walletTxSnap.docs || []).map((doc: any) => {
      const d = doc.data() || {};
      const createdAt = toIsoSafe(d.createdAt || d.created_at);
      return {
        id: `wt_${doc.id}`,
        amount: Number(d.amount || 0),
        type: d.type === 'credit' ? ('credit' as const) : ('debit' as const),
        description: d.description || 'Wallet Transaction',
        status: 'success' as const,
        created_at: createdAt,
        invoiceNumber:
          d.invoiceNumber ||
          (d.type === 'credit' ? generateInvoiceNumber(doc.id, new Date(createdAt)) : undefined),
        paymentId: d.referenceId || d.reference_id || '',
        customerName,
        customerEmail,
      };
    });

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
