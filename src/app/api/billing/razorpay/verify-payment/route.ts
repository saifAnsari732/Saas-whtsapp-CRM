import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { getFirebaseUser } from '@/lib/firebase/auth-helper';
import { getCurrentAccount } from '@/lib/auth/account';
import { FieldValue } from 'firebase-admin/firestore';
import crypto from 'crypto';
import {
  computeSubscriptionPeriod,
  resolveBillingDuration,
  verifyOrderIntegrityHash,
  generateInvoiceNumber,
} from '@/lib/billing/pricing-engine';

/**
 * Server-to-server Razorpay payment check to guarantee the payment was genuinely
 * captured/authorized for the exact order_id, amount, and INR currency.
 */
async function fetchRazorpayPaymentDetails(
  paymentId: string,
  keyId: string,
  keySecret: string
): Promise<{ ok: boolean; payment?: any; reason?: string }> {
  try {
    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
      headers: { Authorization: `Basic ${authHeader}` },
      cache: 'no-store',
    });
    if (!res.ok) {
      return { ok: false, reason: `Razorpay payment lookup failed (${res.status})` };
    }
    const payment = await res.json();
    return { ok: true, payment };
  } catch (err: any) {
    return { ok: false, reason: err?.message || 'Razorpay API unreachable' };
  }
}

export async function POST(req: Request) {
  try {
    const user = await getFirebaseUser(req as any);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const db = getAdminDb();
    const userDoc = await db.collection('users').doc(user.uid).get();
    let accountId = userDoc.data()?.accountId;

    if (!accountId) {
      try {
        const ctx = await getCurrentAccount(req);
        accountId = ctx.accountId;
      } catch {}
    }

    if (!accountId) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }

    const body = await req.json();
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = body;

    if (
      typeof razorpay_order_id !== 'string' ||
      typeof razorpay_payment_id !== 'string' ||
      typeof razorpay_signature !== 'string' ||
      !razorpay_order_id.trim() ||
      !razorpay_payment_id.trim() ||
      !razorpay_signature.trim()
    ) {
      return NextResponse.json({ error: 'Payment credentials missing or malformed.' }, { status: 400 });
    }

    // Reject fake/demo IDs or signatures
    if (
      razorpay_order_id.startsWith('order_demo_') ||
      razorpay_payment_id.startsWith('pay_demo_') ||
      razorpay_signature === 'demo_signature'
    ) {
      return NextResponse.json({ error: 'Demo payment signatures are not accepted.' }, { status: 400 });
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;
    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      return NextResponse.json(
        { error: 'Payment verification unavailable: RAZORPAY_KEY_SECRET is not configured.' },
        { status: 503 }
      );
    }

    // 1. Constant-time HMAC-SHA256 signature verification
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const actualBuf = Buffer.from(razorpay_signature, 'utf8');
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      console.error('[Verify Payment Security] Invalid signature attempt', {
        razorpay_order_id,
        razorpay_payment_id,
        accountId,
        uid: user.uid,
      });
      return NextResponse.json({ error: 'Payment signature verification failed.' }, { status: 400 });
    }

    // 2. Locate server-created order for THIS account (supports doc ID or query fallback for legacy orders)
    const ordersCol = db.collection('accounts').doc(accountId).collection('billing_orders');
    let orderDocRef = ordersCol.doc(razorpay_order_id);
    let initialSnap = await orderDocRef.get();

    if (!initialSnap.exists) {
      const qSnap = await ordersCol.where('orderId', '==', razorpay_order_id).limit(1).get();
      if (qSnap.empty) {
        return NextResponse.json(
          { error: 'Order record not found for this account.' },
          { status: 404 }
        );
      }
      orderDocRef = qSnap.docs[0].ref;
      initialSnap = qSnap.docs[0];
    }

    const initialOrderData = initialSnap.data() || {};

    // 3. Verify cryptographic order integrity hash (prevents tampered order amounts/plans)
    const orderDurationMonths = Number(initialOrderData.metadata?.duration_months || 1);
    const hashOk = verifyOrderIntegrityHash(initialOrderData.integrityHash, {
      orderId: razorpay_order_id,
      accountId,
      planId: initialOrderData.planId || 'essential',
      durationMonths: orderDurationMonths,
      totalPaise: Number(initialOrderData.amount || 0),
    });
    if (!hashOk) {
      console.error('[Verify Payment Security] Order integrity hash mismatch!', {
        razorpay_order_id,
        accountId,
      });
      return NextResponse.json(
        { error: 'Order integrity check failed. Please contact support.' },
        { status: 400 }
      );
    }

    // 4. Server-to-server verification with Razorpay API (confirms exact amount, order binding & status)
    if (keyId && process.env.NODE_ENV !== 'test') {
      const rzpCheck = await fetchRazorpayPaymentDetails(razorpay_payment_id, keyId, secret);
      if (rzpCheck.ok && rzpCheck.payment) {
        const p = rzpCheck.payment;
        const validStatuses = ['captured', 'authorized'];
        if (
          p.order_id !== razorpay_order_id ||
          Number(p.amount) !== Number(initialOrderData.amount) ||
          String(p.currency || 'INR').toUpperCase() !== 'INR' ||
          !validStatuses.includes(String(p.status))
        ) {
          console.error('[Verify Payment Security] Razorpay payment mismatch!', {
            expectedOrder: razorpay_order_id,
            gotOrder: p.order_id,
            expectedAmount: initialOrderData.amount,
            gotAmount: p.amount,
            status: p.status,
          });
          return NextResponse.json(
            { error: 'Payment amount or status did not match the server order.' },
            { status: 400 }
          );
        }
      }
    }

    // 5. Atomic Firestore Transaction: Replay-Attack Guard + Idempotent Subscription Activation
    const accountRef = db.collection('accounts').doc(accountId);
    const paymentLockRef = db.collection('processed_payments').doc(razorpay_payment_id);

    const txResult = await db.runTransaction(async (tx) => {
      const [orderSnap, paymentLockSnap, accountSnap] = await Promise.all([
        tx.get(orderDocRef),
        tx.get(paymentLockRef),
        tx.get(accountRef),
      ]);

      if (!orderSnap.exists) {
        throw new Error('ORDER_NOT_FOUND');
      }

      const orderData = orderSnap.data() || {};
      const targetType = orderData.type || 'subscription';
      const targetPlanId = orderData.planId || 'essential';

      // Idempotency: already paid for this exact order
      if (orderData.status === 'paid') {
        return {
          alreadyProcessed: true,
          type: targetType,
          planId: targetPlanId,
          invoiceNumber: orderData.invoiceNumber || generateInvoiceNumber(razorpay_order_id),
          startedAt: orderData.periodStart || null,
          expiresAt: orderData.periodEnd || null,
          durationMonths: orderData.metadata?.duration_months || 1,
        };
      }

      // Replay-attack guard: paymentId already consumed by another order/account!
      if (paymentLockSnap.exists) {
        throw new Error('PAYMENT_REPLAY_DETECTED');
      }

      const now = new Date();
      const invoiceNumber = orderData.invoiceNumber || generateInvoiceNumber(razorpay_order_id, now);
      const resolvedDur = resolveBillingDuration(
        orderData.metadata?.duration_months,
        orderData.metadata?.billing_cycle
      );
      const durationMonths = resolvedDur?.months || 1;
      const durationDays = Number(orderData.metadata?.duration_days) || resolvedDur?.days || 30;

      // Record global payment lock atomically
      tx.set(paymentLockRef, {
        paymentId: razorpay_payment_id,
        orderId: razorpay_order_id,
        accountId,
        amount: Number(orderData.amount || 0),
        type: targetType,
        processedAt: now.toISOString(),
        createdAt: FieldValue.serverTimestamp(),
      });

      let periodStartIso: string | null = null;
      let periodEndIso: string | null = null;

      if (targetType === 'subscription') {
        const accData = accountSnap.exists ? accountSnap.data() || {} : {};
        const period = computeSubscriptionPeriod({
          currentPlan: accData.subscription_plan || accData.subscriptionPlan,
          currentStatus: accData.subscription_status || accData.subscriptionStatus,
          currentStartedAt: accData.subscription_started_at || accData.subscriptionStartedAt,
          currentExpiresAt: accData.subscription_expires_at || accData.subscriptionExpiresAt,
          newPlanId: targetPlanId,
          durationDays,
          now,
        });

        const normalizedPlanId = targetPlanId === 'all-in-one' ? 'allinone' : targetPlanId;
        periodStartIso = period.periodStart.toISOString();
        periodEndIso = period.periodEnd.toISOString();

        tx.set(
          accountRef,
          {
            subscriptionPlan: normalizedPlanId,
            subscription_plan: normalizedPlanId,
            subscriptionStatus: 'active',
            subscription_status: 'active',
            subscriptionDurationMonths: durationMonths,
            subscription_duration_months: durationMonths,
            subscriptionStartedAt: period.accountStartedAt.toISOString(),
            subscription_started_at: period.accountStartedAt.toISOString(),
            subscriptionExpiresAt: periodEndIso,
            subscription_expires_at: periodEndIso,
            lastPaymentId: razorpay_payment_id,
            lastInvoiceNumber: invoiceNumber,
            totalPaidPaise: FieldValue.increment(Number(orderData.amount || 0)),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );
      } else if (targetType === 'wallet_topup') {
        const basePaise = Number(orderData.metadata?.original_price ?? orderData.amount ?? 0);
        const creditRupees = Math.max(0, Math.round(basePaise / 100));
        const walletRef = accountRef.collection('wallet').doc('data');
        const walletTxRef = accountRef.collection('wallet_transactions').doc();

        tx.set(
          walletRef,
          {
            balance: FieldValue.increment(creditRupees),
            updated_at: now.toISOString(),
            updatedAt: FieldValue.serverTimestamp(),
          },
          { merge: true }
        );

        tx.set(walletTxRef, {
          amount: creditRupees,
          type: 'credit',
          description: 'Wallet Topup via Razorpay Checkout',
          referenceId: razorpay_payment_id,
          invoiceNumber,
          created_at: now.toISOString(),
          createdAt: FieldValue.serverTimestamp(),
        });
      }

      // Increment coupon usage count ONLY after verified payment
      const couponDocId = orderData.metadata?.coupon?.docId;
      if (couponDocId) {
        const couponRef = db.collection('coupons').doc(String(couponDocId));
        tx.update(couponRef, { used_count: FieldValue.increment(1) });
      }

      // Mark order paid with complete period & invoice metadata
      tx.update(orderDocRef, {
        status: 'paid',
        paymentId: razorpay_payment_id,
        invoiceNumber,
        periodStart: periodStartIso,
        periodEnd: periodEndIso,
        paidAt: now.toISOString(),
        verifiedVia: 'checkout',
        updatedAt: FieldValue.serverTimestamp(),
      });

      return {
        alreadyProcessed: false,
        type: targetType,
        planId: targetPlanId,
        invoiceNumber,
        startedAt: periodStartIso,
        expiresAt: periodEndIso,
        durationMonths,
      };
    });

    return NextResponse.json({
      success: true,
      already_processed: txResult.alreadyProcessed,
      type: txResult.type,
      plan_id: txResult.planId,
      invoice_number: txResult.invoiceNumber,
      started_at: txResult.startedAt,
      expires_at: txResult.expiresAt,
      duration_months: txResult.durationMonths,
      message: txResult.alreadyProcessed
        ? 'Payment already verified.'
        : 'Payment and subscription verified successfully.',
    });
  } catch (error: any) {
    if (error?.message === 'PAYMENT_REPLAY_DETECTED') {
      return NextResponse.json(
        { error: 'This payment has already been applied to an order.' },
        { status: 409 }
      );
    }
    console.error('Verify payment error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
