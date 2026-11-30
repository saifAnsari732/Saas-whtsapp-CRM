import { NextResponse } from 'next/server';
import { getFirebaseUser } from '@/lib/firebase/auth-helper';
import { getAdminDb } from '@/lib/firebase/admin';
import {
  normalizePurchasablePlanId,
  resolveBillingDuration,
  calculateSubscriptionQuote,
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

export async function POST(request: Request) {
  try {
    const user = await getFirebaseUser(request as any);
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const {
      code,
      plan_id = 'essential',
      duration_months,
      billing_cycle = 'monthly',
    } = body;

    if (!code || !String(code).trim()) {
      return NextResponse.json({ error: 'Please enter a coupon code' }, { status: 400 });
    }

    const validPlanId = normalizePurchasablePlanId(plan_id) || 'essential';
    const resolvedDuration = resolveBillingDuration(duration_months, billing_cycle);
    if (!resolvedDuration) {
      return NextResponse.json(
        { error: 'Invalid billing duration. Supported durations: 1, 3, 6, or 12 months.' },
        { status: 400 }
      );
    }

    const cleanCode = String(code).trim().toUpperCase();
    let coupon: any = null;
    let couponId = 'promo-' + cleanCode.toLowerCase();

    try {
      const fDb = getAdminDb();
      const queryPromise = fDb.collection('coupons').where('code', '==', cleanCode).limit(1).get();
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 800));
      const snap: any = await Promise.race([queryPromise, timeoutPromise]);
      if (snap && !snap.empty) {
        const doc = snap.docs[0];
        couponId = doc.id;
        coupon = doc.data();
      }
    } catch {}

    if (!coupon && FALLBACK_COUPONS[cleanCode]) {
      coupon = FALLBACK_COUPONS[cleanCode];
    }

    if (!coupon) {
      return NextResponse.json({ error: 'Invalid or expired coupon code' }, { status: 400 });
    }

    if (!coupon.is_active) {
      return NextResponse.json({ error: 'This coupon code is no longer active' }, { status: 400 });
    }

    if (coupon.expires_at) {
      const expiry = new Date(coupon.expires_at).getTime();
      if (!isNaN(expiry) && expiry < Date.now()) {
        return NextResponse.json({ error: 'This coupon code has expired' }, { status: 400 });
      }
    }

    if (coupon.max_uses && Number(coupon.used_count || 0) >= Number(coupon.max_uses)) {
      return NextResponse.json({ error: 'This coupon code has reached its usage limit' }, { status: 400 });
    }

    const quote = calculateSubscriptionQuote(validPlanId, resolvedDuration.months, {
      id: couponId,
      code: coupon.code,
      discount_type: coupon.discount_type,
      discount_value: Number(coupon.discount_value),
    });

    return NextResponse.json({
      success: true,
      valid: true,
      coupon: {
        id: couponId,
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: Number(coupon.discount_value),
      },
      summary: {
        original_price: quote.grossRupees,
        duration_discount_percent: quote.durationDiscountPercent,
        duration_discount_amount: quote.durationDiscountRupees,
        coupon_discount_amount: quote.couponDiscountRupees,
        discount_amount: quote.totalDiscountRupees,
        final_price: quote.subtotalRupees,
        gst_amount: quote.gstRupees,
        total_amount: quote.totalRupees,
        duration_months: quote.durationMonths,
        duration_label: quote.durationLabel,
        billing_cycle: quote.billingCycleKey,
        plan_id: quote.planId,
      },
    });
  } catch (error: any) {
    console.error('[Apply Coupon Error]:', error);
    return NextResponse.json({ error: 'Invalid or expired coupon code' }, { status: 400 });
  }
}
