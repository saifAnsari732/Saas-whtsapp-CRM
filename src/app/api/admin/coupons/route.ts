import {
  requirePlatformAdmin,
  logAdminAction,
  adminJson,
} from '@/lib/auth/admin-guard';
import { isValidFirestoreDocId } from '@/lib/security/sanitize';

const COUPON_CODE_RE = /^[A-Z0-9_-]{2,32}$/;

export async function GET(request: Request) {
  try {
    const auth = await requirePlatformAdmin(request);
    if (!auth.ok) return auth.response;
    const { db: fDb } = auth;

    const coupons: any[] = [];
    try {
      const snap = await fDb.collection('coupons').orderBy('created_at', 'desc').get();
      snap.forEach((doc: any) => {
        coupons.push({ id: doc.id, ...doc.data() });
      });
    } catch (dbErr) {
      console.warn('[Admin Coupons GET] DB query warning:', dbErr);
    }

    if (coupons.length === 0) {
      coupons.push(
        { id: 'promo-saif', code: 'SAIF', discount_type: 'percentage', discount_value: 20, is_active: true, created_at: new Date().toISOString() },
        { id: 'promo-welcome10', code: 'WELCOME10', discount_type: 'percentage', discount_value: 10, is_active: true, created_at: new Date().toISOString() },
        { id: 'promo-techmine50', code: 'TECHMINE50', discount_type: 'percentage', discount_value: 50, is_active: true, created_at: new Date().toISOString() },
        { id: 'promo-flat500', code: 'FLAT500', discount_type: 'fixed', discount_value: 500, is_active: true, created_at: new Date().toISOString() }
      );
    }

    return adminJson({ coupons });
  } catch (error) {
    console.error('[Admin Coupons GET] Error:', error);
    return adminJson({ error: 'Internal Server Error' }, 500);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requirePlatformAdmin(request, { isMutation: true });
    if (!auth.ok) return auth.response;
    const { db: fDb, admin } = auth;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return adminJson({ error: 'Invalid request payload' }, 400);
    }

    const { code, discount_type, discount_value, max_uses, expires_at } = body as Record<string, any>;

    if (!code || !discount_type || discount_value === undefined) {
      return adminJson({ error: 'Code, discount_type, and discount_value are required' }, 400);
    }

    const cleanCode = String(code).trim().toUpperCase();
    if (!COUPON_CODE_RE.test(cleanCode)) {
      return adminJson(
        { error: 'Coupon code must be 2-32 alphanumeric characters (- or _ allowed)' },
        400
      );
    }

    if (discount_type !== 'percentage' && discount_type !== 'fixed') {
      return adminJson({ error: 'discount_type must be percentage or fixed' }, 400);
    }

    const numVal = Number(discount_value);
    if (!Number.isFinite(numVal) || numVal <= 0) {
      return adminJson({ error: 'discount_value must be a positive number' }, 400);
    }
    if (discount_type === 'percentage' && numVal > 100) {
      return adminJson({ error: 'Percentage discount cannot exceed 100%' }, 400);
    }
    if (discount_type === 'fixed' && numVal > 100000) {
      return adminJson({ error: 'Fixed discount cannot exceed 100,000' }, 400);
    }

    let parsedMaxUses: number | null = null;
    if (max_uses !== undefined && max_uses !== null && max_uses !== '') {
      const m = Number(max_uses);
      if (!Number.isFinite(m) || !Number.isInteger(m) || m < 1 || m > 1_000_000) {
        return adminJson({ error: 'max_uses must be an integer between 1 and 1,000,000' }, 400);
      }
      parsedMaxUses = m;
    }

    // Check if code already exists
    const existingSnap = await fDb.collection('coupons').where('code', '==', cleanCode).limit(1).get();
    if (!existingSnap.empty) {
      return adminJson({ error: `Coupon code '${cleanCode}' already exists` }, 400);
    }

    const newCoupon = {
      code: cleanCode,
      discount_type,
      discount_value: numVal,
      max_uses: parsedMaxUses,
      used_count: 0,
      is_active: true,
      expires_at: typeof expires_at === 'string' && expires_at.trim() ? expires_at.trim() : null,
      created_at: new Date().toISOString(),
      created_by: admin.email || admin.uid,
    };

    const docRef = await fDb.collection('coupons').add(newCoupon);

    logAdminAction(fDb, {
      admin_uid: admin.uid,
      admin_email: admin.email,
      action: 'coupons.create',
      target_id: docRef.id,
      details: { code: cleanCode, discount_type, discount_value: numVal },
      ip: admin.ip,
    });

    return adminJson({
      success: true,
      coupon: { id: docRef.id, ...newCoupon },
    });
  } catch (error) {
    console.error('[Admin Coupons POST] Error:', error);
    return adminJson({ error: 'Internal Server Error' }, 500);
  }
}

export async function PATCH(request: Request) {
  try {
    const auth = await requirePlatformAdmin(request, { isMutation: true });
    if (!auth.ok) return auth.response;
    const { db: fDb, admin } = auth;

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return adminJson({ error: 'Invalid request payload' }, 400);
    }

    const { coupon_id, is_active } = body as Record<string, any>;

    if (!coupon_id || !isValidFirestoreDocId(coupon_id)) {
      return adminJson({ error: 'Valid coupon_id is required' }, 400);
    }

    await fDb.collection('coupons').doc(coupon_id).update({
      is_active: Boolean(is_active),
      updated_at: new Date().toISOString(),
    });

    logAdminAction(fDb, {
      admin_uid: admin.uid,
      admin_email: admin.email,
      action: 'coupons.toggle',
      target_id: coupon_id,
      details: { is_active: Boolean(is_active) },
      ip: admin.ip,
    });

    return adminJson({ success: true });
  } catch (error) {
    console.error('[Admin Coupons PATCH] Error:', error);
    return adminJson({ error: 'Internal Server Error' }, 500);
  }
}

export async function DELETE(request: Request) {
  try {
    const auth = await requirePlatformAdmin(request, { isMutation: true });
    if (!auth.ok) return auth.response;
    const { db: fDb, admin } = auth;

    const { searchParams } = new URL(request.url);
    const coupon_id = searchParams.get('id');

    if (!coupon_id || !isValidFirestoreDocId(coupon_id)) {
      return adminJson({ error: 'Valid Coupon ID parameter is required' }, 400);
    }

    await fDb.collection('coupons').doc(coupon_id).delete();

    logAdminAction(fDb, {
      admin_uid: admin.uid,
      admin_email: admin.email,
      action: 'coupons.delete',
      target_id: coupon_id,
      ip: admin.ip,
    });

    return adminJson({ success: true });
  } catch (error) {
    console.error('[Admin Coupons DELETE] Error:', error);
    return adminJson({ error: 'Internal Server Error' }, 500);
  }
}
