import { NextResponse } from 'next/server';
import { getFirebaseUser } from '@/lib/firebase/auth-helper';
import { getAdminDb } from '@/lib/firebase/admin';

const ADMIN_EMAILS = [
  'ansarisaifuddin732@gmail.com',
  'kisandeveloper2@gmail.com',
  ...(process.env.ADMIN_EMAILS ? process.env.ADMIN_EMAILS.split(',').map(e => e.trim().toLowerCase()) : []),
  ...(process.env.NEXT_PUBLIC_ADMIN_EMAILS ? process.env.NEXT_PUBLIC_ADMIN_EMAILS.split(',').map(e => e.trim().toLowerCase()) : [])
];

function checkIsAdmin(userEmail: string | undefined | null, profileRole: string | undefined | null): boolean {
  if (profileRole === 'admin' || profileRole === 'superadmin') return true;
  if (userEmail && ADMIN_EMAILS.includes(userEmail.toLowerCase())) return true;
  return false;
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

    const [usersSnap, accountsSnap, paymentsSnap] = await Promise.all([
      fDb.collection('users').get(),
      fDb.collection('accounts').get(),
      fDb.collectionGroup('payments').limit(50).get().catch(() => ({ docs: [] } as any)),
    ]);

    const totalUsers = usersSnap.size;
    let activeSubscriptions = 0;
    let trialUsers = 0;
    let expiredUsers = 0;

    const now = new Date();
    accountsSnap.forEach(doc => {
      const data = doc.data();
      const status = data.subscription_status || data.subscriptionStatus;
      if (status === 'active') {
        activeSubscriptions++;
      } else if (status === 'trial') {
        const trialEnd = data.trial_ends_at || data.trialEndsAt;
        if (trialEnd && new Date(trialEnd) < now) {
          expiredUsers++;
        } else {
          trialUsers++;
        }
      } else if (status === 'expired') {
        expiredUsers++;
      }
    });

    let totalRevenue = 0;
    const recentTransactions: any[] = [];

    paymentsSnap.docs.forEach((doc: any) => {
      const data = doc.data();
      const amt = Number(data.amount) || 0;
      totalRevenue += amt;
      recentTransactions.push({
        id: doc.id,
        amount: amt,
        type: 'credit',
        description: data.description || 'Subscription Payment',
        reference_id: data.razorpay_payment_id || data.paymentId || doc.id,
        created_at: data.created_at || new Date().toISOString(),
        account_name: data.account_name || 'Account',
        user_name: data.user_name || 'Customer',
        user_email: data.user_email || 'N/A',
        plan: data.plan || 'N/A'
      });
    });

    return NextResponse.json({
      totalUsers,
      activeSubscriptions,
      trialUsers,
      expiredUsers,
      totalRevenue,
      recentTransactions
    });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
