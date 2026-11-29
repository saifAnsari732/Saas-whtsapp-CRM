import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getAdminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';

export async function POST(req: Request) {
  try {
    const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET;
    if (!webhookSecret) {
      return NextResponse.json(
        { error: 'RAZORPAY_WEBHOOK_SECRET is not configured' },
        { status: 503 }
      );
    }

    const payload = await req.text();
    const signature = req.headers.get('x-razorpay-signature');

    if (!signature) {
      return NextResponse.json({ error: 'Missing signature' }, { status: 400 });
    }

    // Constant-time HMAC-SHA256 verification
    const expectedSignature = crypto
      .createHmac('sha256', webhookSecret)
      .update(payload)
      .digest('hex');

    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    const actualBuf = Buffer.from(signature, 'utf8');
    if (
      expectedBuf.length !== actualBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, actualBuf)
    ) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    const event = JSON.parse(payload);
    const eventId =
      req.headers.get('x-razorpay-event-id') || event.id || `evt_${Date.now()}`;
    const db = getAdminDb();

    // Idempotency check in Firestore
    const eventRef = db.collection('billing_webhook_events').doc(String(eventId));
    const existingEvent = await eventRef.get();
    if (existingEvent.exists) {
      return NextResponse.json({ success: true, message: 'Already processed' });
    }

    await eventRef.set({
      eventType: event.event || 'unknown',
      createdAt: FieldValue.serverTimestamp(),
    });

    const payment = event.payload?.payment?.entity;
    const orderId = payment?.order_id;

    if (orderId && (event.event === 'payment.captured' || event.event === 'payment.failed')) {
      // Find matching billing_orders document across accounts via collectionGroup
      const orderSnap = await db
        .collectionGroup('billing_orders')
        .where('orderId', '==', orderId)
        .limit(1)
        .get();

      if (!orderSnap.empty) {
        const orderDoc = orderSnap.docs[0];
        const orderData = orderDoc.data();
        const accountRef = orderDoc.ref.parent.parent;

        if (event.event === 'payment.captured' && orderData.status !== 'paid' && accountRef) {
          await orderDoc.ref.update({
            status: 'paid',
            paymentId: payment.id,
            updatedAt: FieldValue.serverTimestamp(),
          });

          const targetType = orderData.type || 'subscription';
          if (targetType === 'subscription') {
            const billingCycle = orderData.metadata?.billing_cycle || 'monthly';
            const daysToAdd = billingCycle === 'yearly' ? 365 : 30;
            const startedAt = new Date();
            const expiresAt = new Date(startedAt.getTime() + daysToAdd * 24 * 60 * 60 * 1000);
            const normalizedPlanId =
              orderData.planId === 'all-in-one' ? 'allinone' : orderData.planId || 'essential';

            await accountRef.update({
              subscriptionPlan: normalizedPlanId,
              subscription_plan: normalizedPlanId,
              subscriptionStatus: 'active',
              subscription_status: 'active',
              subscriptionStartedAt: startedAt.toISOString(),
              subscription_started_at: startedAt.toISOString(),
              subscriptionExpiresAt: expiresAt.toISOString(),
              subscription_expires_at: expiresAt.toISOString(),
              updatedAt: FieldValue.serverTimestamp(),
            });
          } else if (targetType === 'wallet_topup') {
            const basePaise = Number(orderData.metadata?.original_price ?? orderData.amount ?? 0);
            const creditRupees = Math.max(0, Math.round(basePaise / 100));

            await accountRef
              .collection('wallet')
              .doc('data')
              .set(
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
              description: 'Wallet Topup via Razorpay Webhook',
              referenceId: payment.id,
              created_at: new Date().toISOString(),
              createdAt: FieldValue.serverTimestamp(),
            });
          }
        } else if (event.event === 'payment.failed' && orderData.status !== 'paid') {
          await orderDoc.ref.update({
            status: 'failed',
            updatedAt: FieldValue.serverTimestamp(),
          });
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error('Webhook error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
