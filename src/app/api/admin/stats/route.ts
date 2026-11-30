import { NextResponse } from 'next/server';
import { getFirebaseUser } from '@/lib/firebase/auth-helper';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  evaluateSubscriptionLifecycle,
  generateInvoiceNumber,
} from '@/lib/billing/pricing-engine';

const ADMIN_EMAILS = [
  'ansarisaifuddin732@gmail.com',
  'kisandeveloper2@gmail.com',
  ...(process.env.ADMIN_EMAILS ? process.env.ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()) : []),
  ...(process.env.NEXT_PUBLIC_ADMIN_EMAILS ? process.env.NEXT_PUBLIC_ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()) : []),
];

function checkIsAdmin(userEmail: string | undefined | null, profileRole: string | undefined | null): boolean {
  if (profileRole === 'admin' || profileRole === 'superadmin') return true;
  if (userEmail && ADMIN_EMAILS.includes(userEmail.toLowerCase())) return true;
  return false;
}

function toIsoSafe(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val.toDate === 'function') return val.toDate().toISOString();
  if (typeof val._seconds === 'number') return new Date(val._seconds * 1000).toISOString();
  const d = new Date(val);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export async function GET(request: Request) {
  try {
    const user = await getFirebaseUser(request as any);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const fDb = getAdminDb();
    const userDoc = await fDb.collection('users').doc(user.uid).get();
    const profileRole = userDoc.exists ? userDoc.data()?.role : null;

    if (!checkIsAdmin(user.email, profileRole)) {
      return NextResponse.json({ error: 'Forbidden: Platform Admin access required' }, { status: 403 });
    }

    const [usersSnap, accountsSnap, ordersSnap] = await Promise.all([
      fDb.collection('users').get(),
      fDb.collection('accounts').get(),
      fDb.collectionGroup('billing_orders').limit(150).get().catch(() => ({ docs: [] } as any)),
    ]);

    const totalUsers = usersSnap.size;
    let activeSubscriptions = 0;
    let expiringSoonUsers = 0;
    let trialUsers = 0;
    let expiredUsers = 0;
    let blockedUsers = 0;

    const now = new Date();
    const accountNames = new Map<string, string>();
    accountsSnap.forEach((doc) => {
      const data = doc.data();
      accountNames.set(doc.id, data.name || 'Account');
      const lifecycle = evaluateSubscriptionLifecycle(data, now);

      if (lifecycle.status === 'blocked') {
        blockedUsers++;
      } else if (lifecycle.status === 'active') {
        activeSubscriptions++;
        if (lifecycle.isExpiringSoon) expiringSoonUsers++;
      } else if (lifecycle.status === 'trial') {
        trialUsers++;
      } else {
        expiredUsers++;
      }
    });

    let totalRevenue = 0;
    const recentTransactions: any[] = [];

    (ordersSnap.docs || []).forEach((doc: any) => {
      const d = doc.data() || {};
      const meta = d.metadata || {};
      const amountRupees = Number(d.amount || 0) / 100;
      const isPaid = d.status === 'paid';
      if (isPaid) {
        totalRevenue += amountRupees;
      }

      const createdAt = toIsoSafe(d.paidAt || d.createdAt || d.created_at);
      const durationMonths =
        Number(meta.duration_months) || (meta.billing_cycle === 'yearly' ? 12 : 1);
      const durationLabel =
        meta.duration_label ||
        (durationMonths === 12
          ? '1 Year (12M)'
          : durationMonths === 1
            ? '1 Month'
            : `${durationMonths} Months`);

      const accId = d.accountId || doc.ref.parent?.parent?.id || '';

      recentTransactions.push({
        id: doc.id,
        amount: amountRupees,
        type: 'debit' as const,
        status: isPaid ? 'success' : d.status === 'failed' ? 'failed' : 'pending',
        description:
          d.type === 'wallet_topup'
            ? 'Wallet Top-up'
            : `Subscription: ${(d.planName || d.planId || 'essential').toUpperCase()} (${durationLabel})`,
        reference_id: d.paymentId || d.orderId || doc.id,
        invoiceNumber:
          d.invoiceNumber || generateInvoiceNumber(d.orderId || doc.id, new Date(createdAt)),
        orderId: d.orderId || doc.id,
        paymentId: d.paymentId || '',
        created_at: createdAt,
        account_id: accId,
        account_name: accountNames.get(accId) || 'Account',
        user_name: d.customerName || 'Customer',
        user_email: d.customerEmail || 'N/A',
        customerName: d.customerName || 'Customer',
        customerEmail: d.customerEmail || '',
        plan: d.planName || d.planId || 'N/A',
        planId: d.planId || '',
        durationMonths,
        durationLabel,
        durationDiscountPercent: Number(meta.duration_discount_percent || 0),
        durationDiscountAmount: Number(meta.duration_discount_amount || 0) / 100,
        couponDiscountAmount: Number(meta.coupon_discount_amount || 0) / 100,
        grossAmount: meta.original_price !== undefined ? Number(meta.original_price) / 100 : amountRupees,
        subtotal: meta.final_price !== undefined ? Number(meta.final_price) / 100 : amountRupees,
        discountAmount: Number(meta.discount_amount || 0) / 100,
        gstAmount: Number(meta.gst_amount || 0) / 100,
        couponCode: meta.coupon?.code || '',
        periodStart: d.periodStart || null,
        periodEnd: d.periodEnd || null,
      });
    });

    recentTransactions.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );

    return NextResponse.json({
      totalUsers,
      activeSubscriptions,
      expiringSoonUsers,
      trialUsers,
      expiredUsers,
      blockedUsers,
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      recentTransactions: recentTransactions.slice(0, 100),
    });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
