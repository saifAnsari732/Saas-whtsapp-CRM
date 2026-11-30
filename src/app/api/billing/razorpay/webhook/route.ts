import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { getAdminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import {
  computeSubscriptionPeriod,
  resolveBillingDuration,
  generateInvoiceNumber,
} from '@/lib/billing/pricing-engine';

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
    if (expectedBuf.length !== actualBuf.length || !crypto.timingSafeEqual(expectedBuf, actualBuf)) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
    }

    const event = JSON.parse(payload);
    const eventId = req.headers.get('x-razorpay-event-id') || event.id || `evt_${Date.now()}`;
    const db = getAdminDb();

    // Idempotency check in Firestore for webhook event ID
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
    const paymentId = payment?.id;

    if (orderId && (event.event === 'payment.captured' || event.event === 'payment.failed')) {
      const orderSnap = await db
        .collectionGroup('billing_orders')
        .where('orderId', '==', orderId)
        .limit(1)
        .get();

      if (!orderSnap.empty) {
        const orderDocRef = orderSnap.docs[0].ref;
        const accountRef = orderDocRef.parent.parent;

        if (event.event === 'payment.captured' && accountRef && paymentId) {
          const paymentLockRef = db.collection('processed_payments').doc(String(paymentId));

          await db.runTransaction(async (tx) => {
            const [orderDoc, paymentLockSnap, accountSnap] = await Promise.all([
              tx.get(orderDocRef),
              tx.get(paymentLockRef),
              tx.get(accountRef),
            ]);

            if (!orderDoc.exists) return;
            const orderData = orderDoc.data() || {};

            // Already handled by verify-payment or prior webhook
            if (orderData.status === 'paid' || paymentLockSnap.exists) return;

            // Verify captured amount matches server-created order amount
            if (payment.amount && Number(payment.amount) !== Number(orderData.amount)) {
              console.error('[Razorpay Webhook Security] Amount mismatch', {
                orderId,
                expected: orderData.amount,
                received: payment.amount,
              });
              return;
            }

            const now = new Date();
            const invoiceNumber = orderData.invoiceNumber || generateInvoiceNumber(orderId, now);
            const targetType = orderData.type || 'subscription';
            const resolvedDur = resolveBillingDuration(
              orderData.metadata?.duration_months,
              orderData.metadata?.billing_cycle
            );
            const durationMonths = resolvedDur?.months || 1;
            const durationDays = Number(orderData.metadata?.duration_days) || resolvedDur?.days || 30;

            tx.set(paymentLockRef, {
              paymentId: String(paymentId),
              orderId,
              accountId: accountRef.id,
              amount: Number(orderData.amount || 0),
              type: targetType,
              processedAt: now.toISOString(),
              createdAt: FieldValue.serverTimestamp(),
            });

            let periodStartIso: string | null = null;
            let periodEndIso: string | null = null;

            if (targetType === 'subscription') {
              const accData = accountSnap.exists ? accountSnap.data() || {} : {};
              const normalizedPlanId =
                orderData.planId === 'all-in-one' ? 'allinone' : orderData.planId || 'essential';

              const period = computeSubscriptionPeriod({
                currentPlan: accData.subscription_plan || accData.subscriptionPlan,
                currentStatus: accData.subscription_status || accData.subscriptionStatus,
                currentStartedAt: accData.subscription_started_at || accData.subscriptionStartedAt,
                currentExpiresAt: accData.subscription_expires_at || accData.subscriptionExpiresAt,
                newPlanId: normalizedPlanId,
                durationDays,
                now,
              });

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
                  lastPaymentId: String(paymentId),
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
                description: 'Wallet Topup via Razorpay Webhook',
                referenceId: String(paymentId),
                invoiceNumber,
                created_at: now.toISOString(),
                createdAt: FieldValue.serverTimestamp(),
              });
            }

            const couponDocId = orderData.metadata?.coupon?.docId;
            if (couponDocId) {
              tx.update(db.collection('coupons').doc(String(couponDocId)), {
                used_count: FieldValue.increment(1),
              });
            }

            tx.update(orderDocRef, {
              status: 'paid',
              paymentId: String(paymentId),
              invoiceNumber,
              periodStart: periodStartIso,
              periodEnd: periodEndIso,
              paidAt: now.toISOString(),
              verifiedVia: 'webhook',
              updatedAt: FieldValue.serverTimestamp(),
            });
          });
        } else if (event.event === 'payment.failed') {
          const current = await orderDocRef.get();
          if (current.exists && current.data()?.status !== 'paid') {
            await orderDocRef.update({
              status: 'failed',
              updatedAt: FieldValue.serverTimestamp(),
            });
          }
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
