import { NextResponse } from 'next/server';
import { getFirebaseUser } from '@/lib/firebase/auth-helper';
import { getAdminDb } from '@/lib/firebase/admin';

const PLAN_PRICES: Record<string, { monthly: number; yearly: number }> = {
  coexistence: { monthly: 499, yearly: 5688 },
  essential: { monthly: 699, yearly: 7968 },
  growth: { monthly: 2499, yearly: 28488 },
  allinone: { monthly: 2999, yearly: 34188 },
  'all-in-one': { monthly: 2999, yearly: 34188 },
};

// Built-in promo coupons fallback map (matches Admin Coupons Studio)
const FALLBACK_COUPONS: Record<string, { code: string; discount_type: 'percentage' | 'fixed'; discount_value: number; is_active: boolean }> = {
  'SAIF': { code: 'SAIF', discount_type: 'fixed', discount_value: 998, is_active: true },
  'SPECIAL50': { code: 'SPECIAL50', discount_type: 'percentage', discount_value: 50, is_active: true },
  'WELCOME10': { code: 'WELCOME10', discount_type: 'percentage', discount_value: 10, is_active: true },
  'TECHMINE50': { code: 'TECHMINE50', discount_type: 'percentage', discount_value: 50, is_active: true },
  'TECHMINE CRM50': { code: 'TECHMINE CRM50', discount_type: 'percentage', discount_value: 50, is_active: true },
  'Techmine CRM50': { code: 'Techmine CRM50', discount_type: 'percentage', discount_value: 50, is_active: true },
  'SPECIAL20': { code: 'SPECIAL20', discount_type: 'percentage', discount_value: 20, is_active: true },
  'FLAT500': { code: 'FLAT500', discount_type: 'fixed', discount_value: 500, is_active: true },
  'OFFER50': { code: 'OFFER50', discount_type: 'percentage', discount_value: 50, is_active: true },
};

export async function POST(request: Request) {
  try {
    const user = await getFirebaseUser(request as any);

    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { code, plan_id = 'essential', billing_cycle = 'monthly' } = body;

    if (!code || !code.trim()) {
      return NextResponse.json({ error: 'Please enter a coupon code' }, { status: 400 });
    }

    const cleanCode = String(code).trim().toUpperCase();
    const normalizedPlan = plan_id.toLowerCase().replace(/[-_]/g, '');
    const prices = PLAN_PRICES[normalizedPlan] || PLAN_PRICES.essential;
    const basePrice = billing_cycle === 'yearly' ? prices.yearly : prices.monthly;

    let coupon: any = null;
    let couponId = 'promo-' + cleanCode.toLowerCase();

    // Fast 500ms race for DB lookup to guarantee ultra-fast response time
    try {
      const fDb = getAdminDb();
      const queryPromise = fDb.collection('coupons').where('code', '==', cleanCode).limit(1).get();
      const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 500));
      
      const snap: any = await Promise.race([queryPromise, timeoutPromise]);
      if (snap && !snap.empty) {
        const doc = snap.docs[0];
        couponId = doc.id;
        coupon = doc.data();
      }
    } catch (fErr) {
      // Fallback silently and instantly to memory map for fast UI response
    }

    // Fallback to built-in coupons if DB missed or timed out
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

    if (coupon.max_uses && coupon.used_count >= coupon.max_uses) {
      return NextResponse.json({ error: 'This coupon code has reached its usage limit' }, { status: 400 });
    }

    // Calculate discount amount
    let discountAmount = 0;
    if (coupon.discount_type === 'percentage') {
      discountAmount = Math.round(basePrice * (Number(coupon.discount_value) / 100));
    } else {
      discountAmount = Number(coupon.discount_value);
    }

    // Ensure discount does not exceed base price
    discountAmount = Math.min(basePrice, Math.max(0, discountAmount));
    const finalPrice = Math.max(0, basePrice - discountAmount);
    const gstAmount = Math.round(finalPrice * 0.18);
    const totalAmount = finalPrice + gstAmount;

    return NextResponse.json({
      success: true,
      valid: true,
      coupon: {
        id: couponId,
        code: coupon.code,
        discount_type: coupon.discount_type,
        discount_value: coupon.discount_value,
      },
      summary: {
        original_price: basePrice,
        discount_amount: discountAmount,
        final_price: finalPrice,
        gst_amount: gstAmount,
        total_amount: totalAmount,
        billing_cycle,
        plan_id
      }
    });
  } catch (error: any) {
    console.error('[Apply Coupon Error]:', error);
    return NextResponse.json({ error: 'Invalid or expired coupon code' }, { status: 400 });
  }
}
