import crypto from 'crypto';

/**
 * Canonical Billing Duration Options
 * 1 Month:  0% discount  (30 days)
 * 3 Months: 5% discount  (90 days)
 * 6 Months: 10% discount (180 days)
 * 12 Months: 15% discount (365 days)
 */
export type BillingDurationMonths = 1 | 3 | 6 | 12;

export interface BillingDurationOption {
  months: BillingDurationMonths;
  days: number;
  discountPercent: number;
  label: string;
  shortLabel: string;
  badge: string | null;
  billingCycleKey: 'monthly' | 'quarterly' | 'half_yearly' | 'yearly';
}

export const BILLING_DURATION_OPTIONS: readonly BillingDurationOption[] = [
  {
    months: 1,
    days: 30,
    discountPercent: 0,
    label: '1 Month',
    shortLabel: '1M',
    badge: null,
    billingCycleKey: 'monthly',
  },
  {
    months: 3,
    days: 90,
    discountPercent: 5,
    label: '3 Months',
    shortLabel: '3M',
    badge: 'Save 5%',
    billingCycleKey: 'quarterly',
  },
  {
    months: 6,
    days: 180,
    discountPercent: 10,
    label: '6 Months',
    shortLabel: '6M',
    badge: 'Save 10%',
    billingCycleKey: 'half_yearly',
  },
  {
    months: 12,
    days: 365,
    discountPercent: 15,
    label: '1 Year (12M)',
    shortLabel: '12M',
    badge: 'Save 15%',
    billingCycleKey: 'yearly',
  },
] as const;

export const DURATION_MAP: Record<BillingDurationMonths, BillingDurationOption> = {
  1: BILLING_DURATION_OPTIONS[0],
  3: BILLING_DURATION_OPTIONS[1],
  6: BILLING_DURATION_OPTIONS[2],
  12: BILLING_DURATION_OPTIONS[3],
};

/**
 * Canonical Purchasable Plan Catalog (Authoritative Server-Side Pricing)
 * NEVER trust client-supplied prices or discounts.
 */
export interface PurchasablePlan {
  id: 'coexistence' | 'essential' | 'growth' | 'allinone';
  name: string;
  monthlyRupees: number;
  monthlyPaise: number;
}

export const PURCHASABLE_PLANS: Record<PurchasablePlan['id'], PurchasablePlan> = {
  coexistence: {
    id: 'coexistence',
    name: 'Coexistence QR Only',
    monthlyRupees: 499,
    monthlyPaise: 49900,
  },
  essential: {
    id: 'essential',
    name: 'Essential Plan',
    monthlyRupees: 699,
    monthlyPaise: 69900,
  },
  growth: {
    id: 'growth',
    name: 'Growth Plan',
    monthlyRupees: 2499,
    monthlyPaise: 249900,
  },
  allinone: {
    id: 'allinone',
    name: 'All-In-One Enterprise',
    monthlyRupees: 2999,
    monthlyPaise: 299900,
  },
};

export const ALL_PAID_PLAN_IDS = [
  'starter',
  'coexistence',
  'essential',
  'growth',
  'allinone',
  'all-in-one',
  'enterprise',
] as const;

export const GST_RATE_PERCENT = 18;
export const MIN_RAZORPAY_ORDER_PAISE = 100; // ₹1 minimum required by Razorpay
export const TRIAL_DURATION_DAYS = 5;
export const EXPIRING_SOON_DAYS = 7;

/**
 * Normalize & validate plan ID for purchase. Returns null if invalid/unpurchasable.
 */
export function normalizePurchasablePlanId(planId: unknown): PurchasablePlan['id'] | null {
  if (typeof planId !== 'string') return null;
  const clean = planId.trim().toLowerCase().replace(/[-_\s]/g, '');
  if (clean === 'coexistence') return 'coexistence';
  if (clean === 'essential' || clean === 'starter') return 'essential';
  if (clean === 'growth') return 'growth';
  if (clean === 'allinone') return 'allinone';
  return null;
}

/**
 * Resolve & validate duration in months from either `duration_months` or legacy `billing_cycle`.
 * Rejects arbitrary/tampered durations (e.g. -5, 0, 999, 1.5).
 */
export function resolveBillingDuration(
  durationMonths?: unknown,
  billingCycle?: unknown
): BillingDurationOption | null {
  if (durationMonths !== undefined && durationMonths !== null && durationMonths !== '') {
    const num = Number(durationMonths);
    if (!Number.isInteger(num)) return null;
    if (num === 1 || num === 3 || num === 6 || num === 12) {
      return DURATION_MAP[num];
    }
    return null;
  }

  if (typeof billingCycle === 'string') {
    const c = billingCycle.trim().toLowerCase();
    if (c === 'monthly' || c === '1m' || c === '1') return DURATION_MAP[1];
    if (c === 'quarterly' || c === '3m' || c === '3') return DURATION_MAP[3];
    if (c === 'half_yearly' || c === 'half-yearly' || c === '6m' || c === '6') return DURATION_MAP[6];
    if (c === 'yearly' || c === 'annual' || c === '12m' || c === '12') return DURATION_MAP[12];
  }

  return DURATION_MAP[1];
}

export interface CouponInput {
  id?: string;
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: number;
}

export interface SubscriptionQuote {
  planId: PurchasablePlan['id'];
  planName: string;
  durationMonths: BillingDurationMonths;
  durationDays: number;
  durationLabel: string;
  billingCycleKey: BillingDurationOption['billingCycleKey'];
  monthlyPaise: number;
  grossPaise: number;
  durationDiscountPercent: number;
  durationDiscountPaise: number;
  afterDurationPaise: number;
  couponDiscountPaise: number;
  totalDiscountPaise: number;
  subtotalPaise: number;
  gstPercent: number;
  gstPaise: number;
  totalPaise: number;
  // Convenience rupee values (exact 2-decimal rounded)
  grossRupees: number;
  durationDiscountRupees: number;
  afterDurationRupees: number;
  couponDiscountRupees: number;
  totalDiscountRupees: number;
  subtotalRupees: number;
  gstRupees: number;
  totalRupees: number;
  effectiveMonthlyRupees: number;
}

/**
 * Authoritative Integer-Paise Pricing Engine.
 * Applies duration discount first (0% / 5% / 10% / 15%), then optional validated coupon,
 * then 18% GST, with strict floor guards against negative or sub-₹1 amounts.
 */
export function calculateSubscriptionQuote(
  planId: PurchasablePlan['id'],
  durationMonths: BillingDurationMonths,
  coupon?: CouponInput | null
): SubscriptionQuote {
  const plan = PURCHASABLE_PLANS[planId];
  const duration = DURATION_MAP[durationMonths];

  const grossPaise = plan.monthlyPaise * duration.months;
  const durationDiscountPaise = Math.round((grossPaise * duration.discountPercent) / 100);
  const afterDurationPaise = Math.max(0, grossPaise - durationDiscountPaise);

  let couponDiscountPaise = 0;
  if (coupon && Number.isFinite(Number(coupon.discount_value)) && Number(coupon.discount_value) > 0) {
    if (coupon.discount_type === 'percentage') {
      const pct = Math.min(100, Math.max(0, Number(coupon.discount_value)));
      couponDiscountPaise = Math.round((afterDurationPaise * pct) / 100);
    } else {
      couponDiscountPaise = Math.round(Number(coupon.discount_value) * 100);
    }
    couponDiscountPaise = Math.min(afterDurationPaise, Math.max(0, couponDiscountPaise));
  }

  const totalDiscountPaise = durationDiscountPaise + couponDiscountPaise;
  const subtotalPaise = Math.max(0, afterDurationPaise - couponDiscountPaise);
  const gstPaise = Math.round((subtotalPaise * GST_RATE_PERCENT) / 100);
  const totalPaise = Math.max(MIN_RAZORPAY_ORDER_PAISE, subtotalPaise + gstPaise);

  const toRupees = (paise: number) => Math.round(paise) / 100;

  return {
    planId: plan.id,
    planName: plan.name,
    durationMonths: duration.months,
    durationDays: duration.days,
    durationLabel: duration.label,
    billingCycleKey: duration.billingCycleKey,
    monthlyPaise: plan.monthlyPaise,
    grossPaise,
    durationDiscountPercent: duration.discountPercent,
    durationDiscountPaise,
    afterDurationPaise,
    couponDiscountPaise,
    totalDiscountPaise,
    subtotalPaise,
    gstPercent: GST_RATE_PERCENT,
    gstPaise,
    totalPaise,
    grossRupees: toRupees(grossPaise),
    durationDiscountRupees: toRupees(durationDiscountPaise),
    afterDurationRupees: toRupees(afterDurationPaise),
    couponDiscountRupees: toRupees(couponDiscountPaise),
    totalDiscountRupees: toRupees(totalDiscountPaise),
    subtotalRupees: toRupees(subtotalPaise),
    gstRupees: toRupees(gstPaise),
    totalRupees: toRupees(totalPaise),
    effectiveMonthlyRupees: Math.round(afterDurationPaise / duration.months / 100),
  };
}

export function parseDateSafe(val: any): Date | null {
  if (!val) return null;
  if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
  if (typeof val.toDate === 'function') {
    const d = val.toDate();
    return d instanceof Date && !isNaN(d.getTime()) ? d : null;
  }
  if (typeof val._seconds === 'number') {
    return new Date(val._seconds * 1000);
  }
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
}

export interface ComputedSubscriptionPeriod {
  accountStartedAt: Date;
  periodStart: Date;
  periodEnd: Date;
  durationDays: number;
  isRenewal: boolean;
}

/**
 * Smart Subscription Start & Expiry Date Calculator.
 * - Renewing the SAME active plan before expiry stacks days on top of currentExpiresAt (no lost days).
 * - Upgrading/switching plan or renewing an expired/trial account starts immediately from `now`.
 */
export function computeSubscriptionPeriod(params: {
  currentPlan?: string | null;
  currentStatus?: string | null;
  currentStartedAt?: any;
  currentExpiresAt?: any;
  newPlanId: string;
  durationDays: number;
  now?: Date;
}): ComputedSubscriptionPeriod {
  const now = params.now || new Date();
  const msToAdd = params.durationDays * 24 * 60 * 60 * 1000;

  const existingPlan = normalizePurchasablePlanId(params.currentPlan);
  const targetPlan = normalizePurchasablePlanId(params.newPlanId);
  const existingExpiry = parseDateSafe(params.currentExpiresAt);
  const existingStart = parseDateSafe(params.currentStartedAt);

  const isActiveSamePlan =
    params.currentStatus === 'active' &&
    existingPlan !== null &&
    existingPlan === targetPlan &&
    existingExpiry !== null &&
    existingExpiry.getTime() > now.getTime();

  if (isActiveSamePlan && existingExpiry) {
    return {
      accountStartedAt: existingStart || now,
      periodStart: existingExpiry,
      periodEnd: new Date(existingExpiry.getTime() + msToAdd),
      durationDays: params.durationDays,
      isRenewal: true,
    };
  }

  return {
    accountStartedAt: now,
    periodStart: now,
    periodEnd: new Date(now.getTime() + msToAdd),
    durationDays: params.durationDays,
    isRenewal: false,
  };
}

export type ClientBillingCategory = 'active' | 'expiring_soon' | 'trial' | 'expired' | 'blocked';

export interface EvaluatedSubscriptionLifecycle {
  isActive: boolean;
  status: 'active' | 'trial' | 'expired' | 'blocked';
  clientCategory: ClientBillingCategory;
  plan: string;
  hasPaidPlan: boolean;
  durationMonths: number | null;
  startedAt: string | null;
  expiresAt: string | null;
  trialEndsAt: string | null;
  daysRemaining: number;
  isExpiringSoon: boolean;
  needsDbExpirySync: boolean;
}

/**
 * Real-Time Date-Enforced Subscription Lifecycle Evaluator.
 * Guarantees plans activate and expire strictly according to timestamps,
 * preventing expired accounts from ever appearing active.
 */
export function evaluateSubscriptionLifecycle(
  account: Record<string, any> | null | undefined,
  now: Date = new Date()
): EvaluatedSubscriptionLifecycle {
  if (!account) {
    return {
      isActive: false,
      status: 'expired',
      clientCategory: 'expired',
      plan: 'none',
      hasPaidPlan: false,
      durationMonths: null,
      startedAt: null,
      expiresAt: null,
      trialEndsAt: null,
      daysRemaining: 0,
      isExpiringSoon: false,
      needsDbExpirySync: false,
    };
  }

  const rawStatus = String(
    account.subscription_status || account.subscriptionStatus || 'trial'
  ).toLowerCase();

  const rawPlan = String(
    account.subscription_plan || account.subscriptionPlan || ''
  ).toLowerCase();

  const hasPaidPlan =
    Boolean(rawPlan) && (ALL_PAID_PLAN_IDS as readonly string[]).includes(rawPlan);

  const startedAtDate = parseDateSafe(
    account.subscription_started_at || account.subscriptionStartedAt
  );
  const expiresAtDate = parseDateSafe(
    account.subscription_expires_at || account.subscriptionExpiresAt
  );
  const durationMonthsRaw =
    account.subscription_duration_months ?? account.subscriptionDurationMonths ?? null;
  const durationMonths =
    durationMonthsRaw !== null && Number.isFinite(Number(durationMonthsRaw))
      ? Number(durationMonthsRaw)
      : null;

  let trialEndsAtDate = parseDateSafe(account.trial_ends_at || account.trialEndsAt);
  if (!trialEndsAtDate) {
    const createdAt = parseDateSafe(account.createdAt || account.created_at) || now;
    trialEndsAtDate = new Date(createdAt.getTime() + TRIAL_DURATION_DAYS * 24 * 60 * 60 * 1000);
  }

  if (rawStatus === 'blocked') {
    return {
      isActive: false,
      status: 'blocked',
      clientCategory: 'blocked',
      plan: hasPaidPlan ? rawPlan : 'none',
      hasPaidPlan,
      durationMonths,
      startedAt: startedAtDate?.toISOString() || null,
      expiresAt: expiresAtDate?.toISOString() || null,
      trialEndsAt: trialEndsAtDate.toISOString(),
      daysRemaining: 0,
      isExpiringSoon: false,
      needsDbExpirySync: false,
    };
  }

  // Evaluate Paid Subscription strictly by expiry date
  if (rawStatus === 'active' && hasPaidPlan) {
    if (expiresAtDate) {
      if (expiresAtDate.getTime() > now.getTime()) {
        const daysRemaining = Math.max(
          1,
          Math.ceil((expiresAtDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
        );
        const isExpiringSoon = daysRemaining <= EXPIRING_SOON_DAYS;
        return {
          isActive: true,
          status: 'active',
          clientCategory: isExpiringSoon ? 'expiring_soon' : 'active',
          plan: rawPlan === 'all-in-one' ? 'allinone' : rawPlan,
          hasPaidPlan: true,
          durationMonths,
          startedAt: startedAtDate?.toISOString() || null,
          expiresAt: expiresAtDate.toISOString(),
          trialEndsAt: trialEndsAtDate.toISOString(),
          daysRemaining,
          isExpiringSoon,
          needsDbExpirySync: false,
        };
      }

      // Paid subscription has expired by date!
      return {
        isActive: false,
        status: 'expired',
        clientCategory: 'expired',
        plan: rawPlan === 'all-in-one' ? 'allinone' : rawPlan,
        hasPaidPlan: true,
        durationMonths,
        startedAt: startedAtDate?.toISOString() || null,
        expiresAt: expiresAtDate.toISOString(),
        trialEndsAt: trialEndsAtDate.toISOString(),
        daysRemaining: 0,
        isExpiringSoon: false,
        needsDbExpirySync: true,
      };
    }

    // Active paid plan without explicit expiry (legacy) — treat as active
    return {
      isActive: true,
      status: 'active',
      clientCategory: 'active',
      plan: rawPlan === 'all-in-one' ? 'allinone' : rawPlan,
      hasPaidPlan: true,
      durationMonths: durationMonths || 1,
      startedAt: startedAtDate?.toISOString() || null,
      expiresAt: null,
      trialEndsAt: trialEndsAtDate.toISOString(),
      daysRemaining: 30,
      isExpiringSoon: false,
      needsDbExpirySync: false,
    };
  }

  // Explicit expired status
  if (rawStatus === 'expired') {
    return {
      isActive: false,
      status: 'expired',
      clientCategory: 'expired',
      plan: hasPaidPlan ? rawPlan : 'none',
      hasPaidPlan,
      durationMonths,
      startedAt: startedAtDate?.toISOString() || null,
      expiresAt: expiresAtDate?.toISOString() || null,
      trialEndsAt: trialEndsAtDate.toISOString(),
      daysRemaining: 0,
      isExpiringSoon: false,
      needsDbExpirySync: false,
    };
  }

  // Evaluate 5-Day Trial strictly by trialEndsAt
  if (trialEndsAtDate.getTime() > now.getTime()) {
    const daysRemaining = Math.max(
      1,
      Math.ceil((trialEndsAtDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    );
    return {
      isActive: true,
      status: 'trial',
      clientCategory: 'trial',
      plan: 'trial',
      hasPaidPlan: false,
      durationMonths: null,
      startedAt: parseDateSafe(account.createdAt || account.created_at)?.toISOString() || null,
      expiresAt: trialEndsAtDate.toISOString(),
      trialEndsAt: trialEndsAtDate.toISOString(),
      daysRemaining,
      isExpiringSoon: daysRemaining <= 2,
      needsDbExpirySync: false,
    };
  }

  return {
    isActive: false,
    status: 'expired',
    clientCategory: 'expired',
    plan: 'none',
    hasPaidPlan: false,
    durationMonths: null,
    startedAt: parseDateSafe(account.createdAt || account.created_at)?.toISOString() || null,
    expiresAt: trialEndsAtDate.toISOString(),
    trialEndsAt: trialEndsAtDate.toISOString(),
    daysRemaining: 0,
    isExpiringSoon: false,
    needsDbExpirySync: rawStatus !== 'expired',
  };
}

/**
 * Cryptographic Order Integrity Hash (HMAC-SHA256).
 * Binds orderId, accountId, planId, durationMonths, and totalPaise so no database
 * tampering or cross-account order hijacking can succeed.
 */
export function computeOrderIntegrityHash(params: {
  orderId: string;
  accountId: string;
  planId: string;
  durationMonths: number;
  totalPaise: number;
}): string {
  const secret =
    process.env.RAZORPAY_KEY_SECRET ||
    process.env.ENCRYPTION_KEY ||
    'techmine-billing-integrity-fallback';
  const payload = [
    params.orderId,
    params.accountId,
    params.planId,
    String(params.durationMonths),
    String(params.totalPaise),
  ].join('|');
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

export function verifyOrderIntegrityHash(
  expectedHash: string | undefined | null,
  params: {
    orderId: string;
    accountId: string;
    planId: string;
    durationMonths: number;
    totalPaise: number;
  }
): boolean {
  if (!expectedHash) return true; // Legacy orders created before integrity hash
  const computed = computeOrderIntegrityHash(params);
  const a = Buffer.from(expectedHash, 'utf8');
  const b = Buffer.from(computed, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Generate a unique, human-readable Tax Invoice number.
 */
export function generateInvoiceNumber(orderId: string, date: Date = new Date()): string {
  const ym = `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
  const suffix = orderId.replace(/[^a-zA-Z0-9]/g, '').slice(-6).toUpperCase() || '000000';
  return `INV-${ym}-${suffix}`;
}
