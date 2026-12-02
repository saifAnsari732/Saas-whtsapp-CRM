import { FieldValue } from 'firebase-admin/firestore';
import {
  requirePlatformAdmin,
  isPlatformAdmin,
  isRootAdminEmail,
  logAdminAction,
  adminJson,
} from '@/lib/auth/admin-guard';
import { isValidFirestoreDocId } from '@/lib/security/sanitize';
import {
  evaluateSubscriptionLifecycle,
  resolveBillingDuration,
  generateInvoiceNumber,
} from '@/lib/billing/pricing-engine';

const ALLOWED_ACTIONS = new Set([
  'block',
  'unblock',
  'extend_trial',
  'change_plan',
  'force_bypass',
  'toggle_role',
  'grant_wallet_credit',
]);

function toIsoSafe(val: any): string {
  if (!val) return new Date().toISOString();
  if (typeof val.toDate === 'function') return val.toDate().toISOString();
  if (typeof val._seconds === 'number') return new Date(val._seconds * 1000).toISOString();
  const d = new Date(val);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

export async function GET(request: Request) {
  try {
    const auth = await requirePlatformAdmin(request);
    if (!auth.ok) return auth.response;
    const { db } = auth;

    const usersSnap = await db.collection('users').get();
    const now = new Date();

    const formattedUsers = await Promise.all(
      usersSnap.docs.map(async (docSnap) => {
        const u = docSnap.data();
        const isAdmin = isPlatformAdmin(u.email, u.role);

        let accData: any = null;
        let walletBalance = 0;
        let invoices: any[] = [];
        let totalPaid = 0;

        if (u.accountId && isValidFirestoreDocId(u.accountId)) {
          const [accDoc, walletDoc, ordersSnap] = await Promise.all([
            db.collection('accounts').doc(u.accountId).get().catch(() => null),
            db.collection('accounts').doc(u.accountId).collection('wallet').doc('data').get().catch(() => null),
            db.collection('accounts').doc(u.accountId).collection('billing_orders').limit(30).get().catch(() => null),
          ]);

          if (accDoc?.exists) accData = accDoc.data();
          if (walletDoc?.exists) walletBalance = Number(walletDoc.data()?.balance) || 0;

          if (ordersSnap && !ordersSnap.empty) {
            invoices = ordersSnap.docs
              .map((oDoc) => {
                const d = oDoc.data() || {};
                const meta = d.metadata || {};
                const createdAt = toIsoSafe(d.paidAt || d.createdAt || d.created_at);
                const amountRupees = Number(d.amount || 0) / 100;
                const isPaid = d.status === 'paid';
                if (isPaid) totalPaid += amountRupees;

                const durationMonths =
                  Number(meta.duration_months) || (meta.billing_cycle === 'yearly' ? 12 : 1);
                const durationLabel =
                  meta.duration_label ||
                  (durationMonths === 12
                    ? '1 Year (12M)'
                    : durationMonths === 1
                      ? '1 Month'
                      : `${durationMonths} Months`);

                return {
                  id: oDoc.id,
                  amount: amountRupees,
                  type: 'debit' as const,
                  description:
                    d.type === 'wallet_topup'
                      ? 'Wallet Top-up'
                      : `Subscription: ${(d.planName || d.planId || 'essential').toUpperCase()} (${durationLabel})`,
                  status: isPaid ? ('success' as const) : d.status === 'failed' ? ('failed' as const) : ('pending' as const),
                  created_at: createdAt,
                  invoiceNumber:
                    d.invoiceNumber || generateInvoiceNumber(d.orderId || oDoc.id, new Date(createdAt)),
                  orderId: d.orderId || oDoc.id,
                  paymentId: d.paymentId || '',
                  planId: d.planId || '',
                  planName: d.planName || d.planId || '',
                  durationMonths,
                  durationLabel,
                  durationDiscountPercent: Number(meta.duration_discount_percent || 0),
                  durationDiscountAmount: Number(meta.duration_discount_amount || 0) / 100,
                  couponDiscountAmount: Number(meta.coupon_discount_amount || 0) / 100,
                  grossAmount:
                    meta.original_price !== undefined ? Number(meta.original_price) / 100 : amountRupees,
                  subtotal:
                    meta.final_price !== undefined ? Number(meta.final_price) / 100 : amountRupees,
                  discountAmount: Number(meta.discount_amount || 0) / 100,
                  gstAmount: Number(meta.gst_amount || 0) / 100,
                  couponCode: meta.coupon?.code || '',
                  periodStart: d.periodStart || null,
                  periodEnd: d.periodEnd || null,
                  customerName: d.customerName || u.fullName || u.email || 'Customer',
                  customerEmail: d.customerEmail || u.email || '',
                };
              })
              .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          }
        }

        const lifecycle = evaluateSubscriptionLifecycle(accData, now);

        // Auto-sync expired accounts to Firestore if date has passed
        if (u.accountId && isValidFirestoreDocId(u.accountId) && lifecycle.needsDbExpirySync) {
          db.collection('accounts')
            .doc(u.accountId)
            .update({ subscriptionStatus: 'expired', subscription_status: 'expired' })
            .catch(() => {});
        }

        return {
          id: docSnap.id,
          user_id: u.uid || docSnap.id,
          full_name: u.fullName || u.email || 'User',
          email: u.email,
          role: u.role || (isAdmin ? 'admin' : 'user'),
          is_admin: isAdmin,
          account_id: u.accountId,
          status: lifecycle.status,
          client_category: lifecycle.clientCategory,
          is_expiring_soon: lifecycle.isExpiringSoon,
          plan: lifecycle.plan === 'none' ? 'None' : lifecycle.plan,
          duration_months: lifecycle.durationMonths,
          subscription_started_at: lifecycle.startedAt,
          subscription_expires_at: lifecycle.expiresAt,
          trial_ends_at: lifecycle.trialEndsAt,
          days_remaining: lifecycle.daysRemaining,
          created_at: toIsoSafe(u.createdAt || u.created_at),
          wallet_balance: walletBalance,
          total_paid: Math.round(totalPaid * 100) / 100,
          invoice_count: invoices.filter((inv) => inv.status === 'success').length,
          last_invoice_number: accData?.lastInvoiceNumber || invoices[0]?.invoiceNumber || null,
          invoices: invoices.slice(0, 10),
        };
      })
    );

    return adminJson(formattedUsers);
  } catch (error) {
    console.error('Error fetching admin users:', error);
    return adminJson({ error: 'Internal Server Error' }, 500);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requirePlatformAdmin(request, { isMutation: true });
    if (!auth.ok) return auth.response;
    const { db, admin } = auth;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return adminJson({ error: 'Invalid request payload' }, 400);
    }

    const { user_id, action, plan_id, days, duration_months } = body as Record<string, any>;

    if (!user_id || !action || !isValidFirestoreDocId(user_id)) {
      return adminJson({ error: 'Invalid or missing user_id / action' }, 400);
    }

    if (typeof action !== 'string' || !ALLOWED_ACTIONS.has(action)) {
      return adminJson({ error: 'Unsupported admin action' }, 400);
    }

    const targetUserDoc = await db.collection('users').doc(user_id).get();
    if (!targetUserDoc.exists) {
      return adminJson({ error: 'User profile not found' }, 404);
    }

    const targetProfile = targetUserDoc.data();
    const accountId = targetProfile?.accountId;
    if (!accountId || !isValidFirestoreDocId(accountId)) {
      return adminJson({ error: 'User account not found' }, 404);
    }

    // Protect root superadmins and prevent self-lockout on destructive actions
    if (
      (action === 'block' || action === 'toggle_role') &&
      (isRootAdminEmail(targetProfile?.email) || user_id === admin.uid)
    ) {
      return adminJson(
        { error: 'Forbidden: Cannot modify root superadmin or self' },
        403
      );
    }

    const accountRef = db.collection('accounts').doc(accountId);

    if (action === 'block') {
      await accountRef.update({
        subscriptionStatus: 'blocked',
        subscription_status: 'blocked',
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else if (action === 'unblock') {
      await accountRef.update({
        subscriptionStatus: 'active',
        subscription_status: 'active',
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else if (action === 'extend_trial') {
      const daysToAdd = Number(days ?? 5);
      if (!Number.isFinite(daysToAdd) || !Number.isInteger(daysToAdd) || daysToAdd < 1 || daysToAdd > 3650) {
        return adminJson({ error: 'Invalid trial days (must be 1..3650)' }, 400);
      }
      const accDoc = await accountRef.get();
      const accData = accDoc.data();
      const rawExpiry = accData?.trialEndsAt || accData?.trial_ends_at;
      const currentExpiry = rawExpiry?.toDate?.() || (rawExpiry ? new Date(rawExpiry) : new Date());
      const baseDate = currentExpiry.getTime() > Date.now() ? currentExpiry : new Date();
      baseDate.setDate(baseDate.getDate() + daysToAdd);
      const iso = baseDate.toISOString();
      await accountRef.update({
        trialEndsAt: iso,
        trial_ends_at: iso,
        subscriptionStatus: 'trial',
        subscription_status: 'trial',
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else if (action === 'change_plan' || action === 'force_bypass') {
      const resolvedDur = resolveBillingDuration(duration_months || 1);
      const durationDays = Number(days || resolvedDur?.days || 30);
      if (!Number.isFinite(durationDays) || durationDays < 1 || durationDays > 3650) {
        return adminJson({ error: 'Invalid duration days (must be 1..3650)' }, 400);
      }
      const months = resolvedDur?.months || 1;
      const now = new Date();
      const expiresAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
      const normalizedPlan = plan_id === 'all-in-one' ? 'allinone' : plan_id || 'allinone';

      await accountRef.update({
        subscriptionPlan: normalizedPlan,
        subscription_plan: normalizedPlan,
        subscriptionStatus: 'active',
        subscription_status: 'active',
        subscriptionDurationMonths: months,
        subscription_duration_months: months,
        subscriptionStartedAt: now.toISOString(),
        subscription_started_at: now.toISOString(),
        subscriptionExpiresAt: expiresAt.toISOString(),
        subscription_expires_at: expiresAt.toISOString(),
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else if (action === 'toggle_role') {
      const newRole = targetProfile?.role === 'admin' ? 'user' : 'admin';
      await db.collection('users').doc(user_id).update({ role: newRole, updatedAt: FieldValue.serverTimestamp() });
    } else if (action === 'grant_wallet_credit') {
      const creditAmount = Number(plan_id ?? 500);
      if (!Number.isFinite(creditAmount) || creditAmount < 1 || creditAmount > 100000) {
        return adminJson({ error: 'Invalid wallet credit amount (must be 1..100000)' }, 400);
      }
      const walletRef = accountRef.collection('wallet').doc('data');
      await walletRef.set(
        {
          balance: FieldValue.increment(creditAmount),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      await accountRef.collection('wallet_transactions').add({
        amount: creditAmount,
        type: 'credit',
        description: `Admin Bonus Credit (₹${creditAmount})`,
        referenceId: `ADMIN-${Date.now()}`,
        created_at: new Date().toISOString(),
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    logAdminAction(db, {
      admin_uid: admin.uid,
      admin_email: admin.email,
      action: `users.${action}`,
      target_id: user_id,
      details: { accountId, plan_id, days, duration_months },
      ip: admin.ip,
    });

    return adminJson({ success: true });
  } catch (error) {
    console.error('Error updating admin user:', error);
    return adminJson({ error: 'Internal Server Error' }, 500);
  }
}
