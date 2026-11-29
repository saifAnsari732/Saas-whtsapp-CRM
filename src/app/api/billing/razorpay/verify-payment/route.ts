import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { getFirebaseUser } from '@/lib/firebase/auth-helper';
import { getCurrentAccount } from '@/lib/auth/account';
import { FieldValue } from 'firebase-admin/firestore';
import crypto from 'crypto';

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
        const ctx = await getCurrentAccount();
        accountId = ctx.accountId;
      } catch {}
    }

    if (!accountId) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }

    const body = await req.json();
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
    } = body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json({ error: 'Payment credentials missing.' }, { status: 400 });
    }

    // Never allow fake/demo order IDs or signatures
    if (
      String(razorpay_order_id).startsWith('order_demo_') ||
      String(razorpay_signature) === 'demo_signature'
    ) {
      return NextResponse.json(
        { error: 'Demo payment signatures are not accepted.' },
        { status: 400 }
      );
    }

    const secret = process.env.RAZORPAY_KEY_SECRET;
    if (!secret) {
      return NextResponse.json(
        { error: 'Payment verification unavailable: RAZORPAY_KEY_SECRET is not configured.' },
        { status: 503 }
      );
    }

    // Constant-time HMAC-SHA256 verification
    const text = `${razorpay_order_id}|${razorpay_payment_id}`;
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(text)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const actualBuf = Buffer.from(String(razorpay_signature), 'utf8');
    if (
      expectedBuf.length !== actualBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, actualBuf)
    ) {
      console.error('[Verify Payment Security] Invalid signature attempt', {
        razorpay_order_id,
        razorpay_payment_id,
        accountId,
      });
      return NextResponse.json(
        { error: 'Payment signature verification failed.' },
        { status: 400 }
      );
    }

    // Look up the server-created order in Firestore
    const snap = await db
      .collection('accounts')
      .doc(accountId)
      .collection('billing_orders')
      .where('orderId', '==', razorpay_order_id)
      .limit(1)
      .get();

    if (snap.empty) {
      return NextResponse.json(
        { error: 'Order record not found for this account.' },
        { status: 404 }
      );
    }

    const orderDocRef = snap.docs[0].ref;
    const orderData = snap.docs[0].data();

    const targetType = orderData.type || 'subscription';
    const targetPlanId = orderData.planId || 'essential';
    const targetBillingCycle = orderData.metadata?.billing_cycle || 'monthly';

    // Idempotency guard: prevent replay attacks / double wallet credits
    if (orderData.status === 'paid') {
      return NextResponse.json({
        success: true,
        already_processed: true,
        type: targetType,
        plan_id: targetPlanId,
        message: 'Payment already verified.',
      });
    }

    await orderDocRef.update({
      status: 'paid',
      paymentId: razorpay_payment_id,
      updatedAt: FieldValue.serverTimestamp(),
    });

    const accountRef = db.collection('accounts').doc(accountId);

    if (targetType === 'subscription') {
      const daysToAdd = targetBillingCycle === 'yearly' ? 365 : 30;
      const startedAt = new Date();
      const expiresAt = new Date(startedAt.getTime() + daysToAdd * 24 * 60 * 60 * 1000);

      const normalizedPlanId = targetPlanId === 'all-in-one' ? 'allinone' : targetPlanId;
      const startedAtIso = startedAt.toISOString();
      const expiresAtIso = expiresAt.toISOString();

      await accountRef.update({
        subscriptionPlan: normalizedPlanId,
        subscription_plan: normalizedPlanId,
        subscriptionStatus: 'active',
        subscription_status: 'active',
        subscriptionStartedAt: startedAtIso,
        subscription_started_at: startedAtIso,
        subscriptionExpiresAt: expiresAtIso,
        subscription_expires_at: expiresAtIso,
        updatedAt: FieldValue.serverTimestamp(),
      });
    } else if (targetType === 'wallet_topup') {
      // Derive credit strictly from server-stored orderData (pre-GST base amount in paise)
      const basePaise = Number(orderData.metadata?.original_price ?? orderData.amount ?? 0);
      const creditRupees = Math.max(0, Math.round(basePaise / 100));
      const walletRef = accountRef.collection('wallet').doc('data');

      await walletRef.set(
        {
          balance: FieldValue.increment(creditRupees),
          updated_at: new Date().toISOString(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );

      await accountRef.collection('wallet_transactions').add({
        amount: creditRupees,
        type: 'credit',
        description: 'Wallet Topup via Razorpay Checkout',
        referenceId: razorpay_payment_id,
        created_at: new Date().toISOString(),
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    return NextResponse.json({
      success: true,
      type: targetType,
      plan_id: targetPlanId,
      message: 'Payment and subscription verified successfully.',
    });
  } catch (error: any) {
    console.error('Verify payment error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
