import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { getFirebaseUser } from '@/lib/firebase/auth-helper';
import { getCurrentAccount } from '@/lib/auth/account';
import { FieldValue } from 'firebase-admin/firestore';
import {
  normalizePurchasablePlanId,
  resolveBillingDuration,
  calculateSubscriptionQuote,
  computeOrderIntegrityHash,
  generateInvoiceNumber,
  GST_RATE_PERCENT,
  type CouponInput,
} from '@/lib/billing/pricing-engine';

const FALLBACK_COUPONS: Record<string, { code: string; discount_type: 'percentage' | 'fixed'; discount_value: number; is_active: boolean }> = {
  SPECIAL50: { code: 'SPECIAL50', discount_type: 'percentage', discount_value: 50, is_active: true },
  WELCOME10: { code: 'WELCOME10', discount_type: 'percentage', discount_value: 10, is_active: true },
  TECHMINE50: { code: 'TECHMINE50', discount_type: 'percentage', discount_value: 50, is_active: true },
  'TECHMINE CRM50': { code: 'TECHMINE CRM50', discount_type: 'percentage', discount_value: 50, is_active: true },
  SPECIAL20: { code: 'SPECIAL20', discount_type: 'percentage', discount_value: 20, is_active: true },
  FLAT500: { code: 'FLAT500', discount_type: 'fixed', discount_value: 500, is_active: true },
  OFFER50: { code: 'OFFER50', discount_type: 'percentage', discount_value: 50, is_active: true },
};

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
    const {
      plan_id,
      type = 'subscription',
      duration_months,
      billing_cycle = 'monthly',
      amount: customAmount,
      coupon_code,
    } = body;

    if (type !== 'subscription' && type !== 'wallet_topup') {
      return NextResponse.json({ error: 'Invalid order type.' }, { status: 400 });
    }

    let total_amount = 0;
    let gst_amount = 0;
    let subtotal_price = 0;
    let gross_price = 0;
    let duration_discount_amount = 0;
    let duration_discount_percent = 0;
    let coupon_discount_amount = 0;
    let total_discount_amount = 0;
    let durationMonths = 1;
    let durationDays = 30;
    let durationLabel = '1 Month';
    let billingCycleKey = 'monthly';
    let applied_coupon: any = null;
    let couponDocId: string | null = null;
    let canonicalPlanId = 'wallet_topup';
    let canonicalPlanName = 'Wallet Top-up';

    if (type === 'wallet_topup') {
      const parsedRupees = Number(customAmount);
      if (!Number.isFinite(parsedRupees) || parsedRupees < 10 || parsedRupees > 500000) {
        return NextResponse.json(
          { error: 'Wallet top-up amount must be between ₹10 and ₹5,00,000.' },
          { status: 400 }
        );
      }
      subtotal_price = Math.round(parsedRupees) * 100;
      gross_price = subtotal_price;
      gst_amount = Math.round((subtotal_price * GST_RATE_PERCENT) / 100);
      total_amount = subtotal_price + gst_amount;
    } else {
      // Strictly validate plan & duration from server-side catalog — NEVER trust client prices
      const validPlanId = normalizePurchasablePlanId(plan_id);
      if (!validPlanId) {
        return NextResponse.json(
          { error: 'Invalid or non-purchasable subscription plan selected.' },
          { status: 400 }
        );
      }

      const resolvedDuration = resolveBillingDuration(duration_months, billing_cycle);
      if (!resolvedDuration) {
        return NextResponse.json(
          { error: 'Invalid billing duration. Supported durations: 1, 3, 6, or 12 months.' },
          { status: 400 }
        );
      }

      // Validate optional coupon server-side (NOTE: used_count is ONLY incremented on verified payment!)
      let validatedCoupon: CouponInput | null = null;
      if (coupon_code && typeof coupon_code === 'string' && coupon_code.trim()) {
        const cleanCode = coupon_code.trim().toUpperCase();
        let coupon: any = null;
        try {
          const snap = await db.collection('coupons').where('code', '==', cleanCode).limit(1).get();
          if (!snap.empty) {
            couponDocId = snap.docs[0].id;
            coupon = snap.docs[0].data();
          }
        } catch {}

        if (!coupon && FALLBACK_COUPONS[cleanCode]) {
          coupon = FALLBACK_COUPONS[cleanCode];
        }

        if (coupon && coupon.is_active) {
          const isExpired = coupon.expires_at ? new Date(coupon.expires_at).getTime() < Date.now() : false;
          const isLimitReached = coupon.max_uses ? Number(coupon.used_count || 0) >= Number(coupon.max_uses) : false;

          if (!isExpired && !isLimitReached) {
            validatedCoupon = {
              id: couponDocId || `promo-${cleanCode.toLowerCase()}`,
              code: coupon.code,
              discount_type: coupon.discount_type,
              discount_value: Number(coupon.discount_value),
            };
          }
        }
      }

      const quote = calculateSubscriptionQuote(validPlanId, resolvedDuration.months, validatedCoupon);

      canonicalPlanId = quote.planId;
      canonicalPlanName = quote.planName;
      durationMonths = quote.durationMonths;
      durationDays = quote.durationDays;
      durationLabel = quote.durationLabel;
      billingCycleKey = quote.billingCycleKey;
      gross_price = quote.grossPaise;
      duration_discount_percent = quote.durationDiscountPercent;
      duration_discount_amount = quote.durationDiscountPaise;
      coupon_discount_amount = quote.couponDiscountPaise;
      total_discount_amount = quote.totalDiscountPaise;
      subtotal_price = quote.subtotalPaise;
      gst_amount = quote.gstPaise;
      total_amount = quote.totalPaise;

      if (validatedCoupon) {
        applied_coupon = {
          id: validatedCoupon.id,
          docId: couponDocId,
          code: validatedCoupon.code,
          discount_type: validatedCoupon.discount_type,
          discount_value: validatedCoupon.discount_value,
          discount_amount_paise: coupon_discount_amount,
        };
      }
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      return NextResponse.json(
        {
          error:
            'Razorpay keys are not configured on the server. Please set NEXT_PUBLIC_RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in Environment Variables.',
        },
        { status: 503 }
      );
    }

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const rzpResponse = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Basic ${authHeader}`,
      },
      body: JSON.stringify({
        amount: total_amount,
        currency: 'INR',
        receipt: `rcpt_${Date.now()}_${accountId.substring(0, 8)}`,
        notes: {
          account_id: accountId,
          user_id: user.uid,
          plan_id: canonicalPlanId,
          duration_months: String(durationMonths),
          order_type: type,
        },
      }),
    });

    if (!rzpResponse.ok) {
      const errorData = await rzpResponse.json().catch(() => ({}));
      console.error('[Razorpay Order Creation Failed]', errorData);
      return NextResponse.json(
        {
          error:
            errorData?.error?.description ||
            `Razorpay gateway error (${rzpResponse.status}). Please check your Razorpay API keys.`,
        },
        { status: 502 }
      );
    }

    const order = await rzpResponse.json();
    const now = new Date();
    const invoiceNumber = generateInvoiceNumber(order.id, now);
    const integrityHash = computeOrderIntegrityHash({
      orderId: order.id,
      accountId,
      planId: canonicalPlanId,
      durationMonths,
      totalPaise: total_amount,
    });

    // Persist authoritative order record in Firestore (must succeed for verification security)
    await db
      .collection('accounts')
      .doc(accountId)
      .collection('billing_orders')
      .doc(order.id)
      .set({
        orderId: order.id,
        invoiceNumber,
        accountId,
        createdByUid: user.uid,
        customerEmail: user.email || userDoc.data()?.email || '',
        customerName: userDoc.data()?.fullName || userDoc.data()?.name || user.displayName || 'Customer',
        amount: total_amount,
        currency: 'INR',
        planId: canonicalPlanId,
        planName: canonicalPlanName,
        type,
        status: 'created',
        integrityHash,
        expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString(),
        metadata: {
          billing_cycle: billingCycleKey,
          duration_months: durationMonths,
          duration_days: durationDays,
          duration_label: durationLabel,
          duration_discount_percent,
          duration_discount_amount,
          coupon_discount_amount,
          gst_amount,
          original_price: gross_price,
          discount_amount: total_discount_amount,
          final_price: subtotal_price,
          coupon: applied_coupon,
        },
        created_at: now.toISOString(),
        createdAt: FieldValue.serverTimestamp(),
      });

    return NextResponse.json({
      order_id: order.id,
      invoice_number: invoiceNumber,
      key_id: keyId,
      amount: total_amount,
      currency: 'INR',
      gst_amount,
      discount_amount: total_discount_amount,
      duration_discount_amount,
      duration_discount_percent,
      coupon_discount_amount,
      applied_coupon,
      plan: {
        id: canonicalPlanId,
        name: canonicalPlanName,
        price: subtotal_price,
        original_price: gross_price,
        billing_cycle: billingCycleKey,
        duration_months: durationMonths,
        duration_days: durationDays,
        duration_label: durationLabel,
      },
    });
  } catch (error: any) {
    console.error('Create order error:', error);
    return NextResponse.json(
      { error: error.message || 'Internal server error' },
      { status: 500 }
    );
  }
}
