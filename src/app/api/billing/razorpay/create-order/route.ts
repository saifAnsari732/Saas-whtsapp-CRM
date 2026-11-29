import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase/admin';
import { getFirebaseUser } from '@/lib/firebase/auth-helper';
import { getCurrentAccount } from '@/lib/auth/account';
import { FieldValue } from 'firebase-admin/firestore';

const PLAN_PRICES_PAISE: Record<string, { name: string; monthly: number; yearly: number }> = {
  coexistence: { name: 'Coexistence QR Only', monthly: 49900, yearly: 568800 },
  essential: { name: 'Essential', monthly: 69900, yearly: 796800 },
  growth: { name: 'Growth', monthly: 249900, yearly: 2848800 },
  allinone: { name: 'All-In-One Enterprise', monthly: 299900, yearly: 3418800 },
  'all-in-one': { name: 'All-In-One Enterprise', monthly: 299900, yearly: 3418800 },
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
        const ctx = await getCurrentAccount();
        accountId = ctx.accountId;
      } catch {}
    }

    if (!accountId) {
      return NextResponse.json({ error: 'Account not found' }, { status: 404 });
    }

    const body = await req.json();
    const { plan_id, type = 'subscription', billing_cycle = 'monthly', amount: customAmount, coupon_code } = body;

    let total_amount = 0;
    let gst_amount = 0;
    let price = 0;
    let original_price = 0;
    let discount_amount = 0;
    let applied_coupon: any = null;
    let planData: any = null;

    if (type === 'wallet_topup') {
      price = (customAmount || 100) * 100;
      original_price = price;
      gst_amount = Math.round(price * 0.18);
      total_amount = price + gst_amount;
      planData = { id: 'wallet_topup', name: 'Wallet Top-up', price };
    } else {
      const normalizedPlan = (plan_id || 'essential').toLowerCase().replace(/[-_]/g, '');
      const planInfo = PLAN_PRICES_PAISE[normalizedPlan] || PLAN_PRICES_PAISE.essential;

      price = billing_cycle === 'yearly' ? planInfo.yearly : planInfo.monthly;
      original_price = price;
      planData = { id: plan_id || 'essential', name: planInfo.name, price };

      if (coupon_code && typeof coupon_code === 'string' && coupon_code.trim()) {
        try {
          const cleanCode = coupon_code.trim().toUpperCase();
          let coupon: any = null;
          let cDocId = 'promo-' + cleanCode.toLowerCase();

          try {
            const snap = await db.collection('coupons').where('code', '==', cleanCode).limit(1).get();
            if (!snap.empty) {
              const cDoc = snap.docs[0];
              cDocId = cDoc.id;
              coupon = cDoc.data();
              db.collection('coupons').doc(cDoc.id).update({
                used_count: FieldValue.increment(1),
              }).catch(() => {});
            }
          } catch (e) {}

          const FALLBACK_MAP: Record<string, { code: string; discount_type: 'percentage' | 'fixed'; discount_value: number; is_active: boolean }> = {
            SAIF: { code: 'SAIF', discount_type: 'fixed', discount_value: 998, is_active: true },
            SPECIAL50: { code: 'SPECIAL50', discount_type: 'percentage', discount_value: 50, is_active: true },
            WELCOME10: { code: 'WELCOME10', discount_type: 'percentage', discount_value: 10, is_active: true },
            CHATFLYR50: { code: 'CHATFLYR50', discount_type: 'percentage', discount_value: 50, is_active: true },
            FLAT500: { code: 'FLAT500', discount_type: 'fixed', discount_value: 500, is_active: true },
          };

          if (!coupon && FALLBACK_MAP[cleanCode]) {
            coupon = FALLBACK_MAP[cleanCode];
          }

          if (coupon && coupon.is_active) {
            const isExpired = coupon.expires_at ? new Date(coupon.expires_at).getTime() < Date.now() : false;
            const isLimitReached = coupon.max_uses ? coupon.used_count >= coupon.max_uses : false;

            if (!isExpired && !isLimitReached) {
              if (coupon.discount_type === 'percentage') {
                discount_amount = Math.round(price * (Number(coupon.discount_value) / 100));
              } else {
                discount_amount = Number(coupon.discount_value) * 100;
              }

              discount_amount = Math.min(price, Math.max(0, discount_amount));
              price = Math.max(0, price - discount_amount);

              applied_coupon = {
                id: cDocId,
                code: coupon.code,
                discount_type: coupon.discount_type,
                discount_value: coupon.discount_value,
                discount_amount_paise: discount_amount,
              };
            }
          }
        } catch (cErr) {
          console.warn('[Razorpay Order] Coupon warning:', cErr);
        }
      }

      gst_amount = Math.round(price * 0.18);
      total_amount = price + gst_amount;
    }

    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;

    if (!keyId || !keySecret) {
      const demoOrderId = `order_demo_${Date.now()}`;
      try {
        await db.collection('accounts').doc(accountId).collection('billing_orders').add({
          orderId: demoOrderId,
          amount: total_amount,
          currency: 'INR',
          planId: plan_id || 'essential',
          type,
          status: 'created',
          metadata: {
            billing_cycle,
            gst_amount,
            original_price,
            discount_amount,
            final_price: price,
            coupon: applied_coupon,
            is_demo: true,
          },
          createdAt: FieldValue.serverTimestamp(),
        });
      } catch (dbErr) {
        console.warn('[Razorpay Demo Order] Insert warning:', dbErr);
      }

      return NextResponse.json({
        order_id: demoOrderId,
        amount: total_amount,
        currency: 'INR',
        is_demo: true,
        message: 'Razorpay demo fallback mode active.',
        plan: {
          id: planData.id,
          name: planData.name,
          price,
          original_price,
          billing_cycle,
        },
      });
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
      }),
    });

    if (!rzpResponse.ok) {
      const errorData = await rzpResponse.json();
      console.error('[Razorpay Order Creation Failed]', errorData);
      const demoOrderId = `order_demo_${Date.now()}`;
      return NextResponse.json({
        order_id: demoOrderId,
        amount: total_amount,
        currency: 'INR',
        is_demo: true,
        message: errorData.error?.description || 'Gateway error. Fallback demo order active.',
        plan: {
          id: planData.id,
          name: planData.name,
          price,
          original_price,
          billing_cycle,
        },
      });
    }

    const order = await rzpResponse.json();

    try {
      await db.collection('accounts').doc(accountId).collection('billing_orders').add({
        orderId: order.id,
        amount: total_amount,
        currency: 'INR',
        planId: plan_id || 'essential',
        type,
        status: 'created',
        metadata: {
          billing_cycle,
          gst_amount,
          original_price,
          discount_amount,
          final_price: price,
          coupon: applied_coupon,
        },
        createdAt: FieldValue.serverTimestamp(),
      });
    } catch (dbErr) {
      console.warn('[Razorpay Order] Firestore write error:', dbErr);
    }

    return NextResponse.json({
      order_id: order.id,
      key_id: keyId,
      amount: total_amount,
      currency: 'INR',
      gst_amount,
      discount_amount,
      applied_coupon,
      plan: {
        id: planData.id,
        name: planData.name,
        price,
        original_price,
        billing_cycle,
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
