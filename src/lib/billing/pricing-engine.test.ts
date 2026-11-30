import { describe, it, expect } from 'vitest';
import {
  calculateSubscriptionQuote,
  computeOrderIntegrityHash,
  computeSubscriptionPeriod,
  evaluateSubscriptionLifecycle,
  generateInvoiceNumber,
  normalizePurchasablePlanId,
  resolveBillingDuration,
  verifyOrderIntegrityHash,
} from './pricing-engine';

describe('Billing Pricing Engine & Security Controls', () => {
  describe('Duration & Discount Tiers (1M: 0%, 3M: 5%, 6M: 10%, 12M: 15%)', () => {
    it('calculates 1-month Essential plan with 0% duration discount and 18% GST', () => {
      const q = calculateSubscriptionQuote('essential', 1);
      expect(q.grossPaise).toBe(69900);
      expect(q.durationDiscountPercent).toBe(0);
      expect(q.durationDiscountPaise).toBe(0);
      expect(q.subtotalPaise).toBe(69900);
      expect(q.gstPaise).toBe(Math.round(69900 * 0.18));
      expect(q.totalPaise).toBe(69900 + Math.round(69900 * 0.18));
      expect(q.durationDays).toBe(30);
    });

    it('calculates 3-month Growth plan with exact 5% discount', () => {
      const q = calculateSubscriptionQuote('growth', 3);
      const gross = 249900 * 3;
      const expectedDisc = Math.round(gross * 0.05);
      expect(q.grossPaise).toBe(gross);
      expect(q.durationDiscountPercent).toBe(5);
      expect(q.durationDiscountPaise).toBe(expectedDisc);
      expect(q.subtotalPaise).toBe(gross - expectedDisc);
      expect(q.durationDays).toBe(90);
    });

    it('calculates 6-month Coexistence plan with exact 10% discount', () => {
      const q = calculateSubscriptionQuote('coexistence', 6);
      const gross = 49900 * 6;
      const expectedDisc = Math.round(gross * 0.10);
      expect(q.grossPaise).toBe(gross);
      expect(q.durationDiscountPercent).toBe(10);
      expect(q.durationDiscountPaise).toBe(expectedDisc);
      expect(q.subtotalPaise).toBe(gross - expectedDisc);
      expect(q.durationDays).toBe(180);
    });

    it('calculates 12-month All-In-One plan with exact 15% discount', () => {
      const q = calculateSubscriptionQuote('allinone', 12);
      const gross = 299900 * 12;
      const expectedDisc = Math.round(gross * 0.15);
      expect(q.grossPaise).toBe(gross);
      expect(q.durationDiscountPercent).toBe(15);
      expect(q.durationDiscountPaise).toBe(expectedDisc);
      expect(q.subtotalPaise).toBe(gross - expectedDisc);
      expect(q.durationDays).toBe(365);
    });

    it('stacks coupon discount after duration discount and enforces ₹1 (100 paise) minimum floor', () => {
      const q = calculateSubscriptionQuote('coexistence', 1, {
        code: 'HUGE9999',
        discount_type: 'fixed',
        discount_value: 99999,
      });
      expect(q.subtotalPaise).toBe(0);
      expect(q.gstPaise).toBe(0);
      expect(q.totalPaise).toBe(100); // Razorpay minimum ₹1 floor — never negative or 0
    });
  });

  describe('Input Tampering & Injection Rejection', () => {
    it('rejects non-purchasable or invalid plan IDs', () => {
      expect(normalizePurchasablePlanId('trial')).toBeNull();
      expect(normalizePurchasablePlanId('enterprise')).toBeNull();
      expect(normalizePurchasablePlanId('admin')).toBeNull();
      expect(normalizePurchasablePlanId('')).toBeNull();
      expect(normalizePurchasablePlanId(null)).toBeNull();
      expect(normalizePurchasablePlanId('all-in-one')).toBe('allinone');
      expect(normalizePurchasablePlanId('coexistence')).toBe('coexistence');
    });

    it('rejects tampered or unsupported durations', () => {
      expect(resolveBillingDuration(-3)).toBeNull();
      expect(resolveBillingDuration(0)).toBeNull();
      expect(resolveBillingDuration(2)).toBeNull();
      expect(resolveBillingDuration(24)).toBeNull();
      expect(resolveBillingDuration(1.5)).toBeNull();
      expect(resolveBillingDuration('NaN')).toBeNull();
      expect(resolveBillingDuration(3)?.discountPercent).toBe(5);
      expect(resolveBillingDuration(6)?.discountPercent).toBe(10);
      expect(resolveBillingDuration(12)?.discountPercent).toBe(15);
    });
  });

  describe('Cryptographic Order Integrity Hash', () => {
    it('verifies untampered order and rejects any tampered field', () => {
      const base = {
        orderId: 'order_Qz123456789',
        accountId: 'acc_123',
        planId: 'growth',
        durationMonths: 6,
        totalPaise: 1592113,
      };
      const hash = computeOrderIntegrityHash(base);

      expect(verifyOrderIntegrityHash(hash, base)).toBe(true);
      // Tampered amount
      expect(verifyOrderIntegrityHash(hash, { ...base, totalPaise: 100 })).toBe(false);
      // Cross-account hijack attempt
      expect(verifyOrderIntegrityHash(hash, { ...base, accountId: 'acc_attacker' })).toBe(false);
      // Duration escalation attempt
      expect(verifyOrderIntegrityHash(hash, { ...base, durationMonths: 12 })).toBe(false);
      // Plan escalation attempt
      expect(verifyOrderIntegrityHash(hash, { ...base, planId: 'allinone' })).toBe(false);
    });
  });

  describe('Smart Subscription Period & Date-Enforced Lifecycle', () => {
    it('stacks days when renewing the same active plan early', () => {
      const now = new Date('2026-06-01T00:00:00.000Z');
      const existingStart = new Date('2026-05-01T00:00:00.000Z');
      const existingExpiry = new Date('2026-06-15T00:00:00.000Z');

      const period = computeSubscriptionPeriod({
        currentPlan: 'growth',
        currentStatus: 'active',
        currentStartedAt: existingStart,
        currentExpiresAt: existingExpiry,
        newPlanId: 'growth',
        durationDays: 90,
        now,
      });

      expect(period.isRenewal).toBe(true);
      expect(period.accountStartedAt.toISOString()).toBe(existingStart.toISOString());
      expect(period.periodStart.toISOString()).toBe(existingExpiry.toISOString());
      expect(period.periodEnd.getTime()).toBe(existingExpiry.getTime() + 90 * 86400000);
    });

    it('starts immediately from now when upgrading to a different plan', () => {
      const now = new Date('2026-06-01T00:00:00.000Z');
      const existingExpiry = new Date('2026-06-15T00:00:00.000Z');

      const period = computeSubscriptionPeriod({
        currentPlan: 'essential',
        currentStatus: 'active',
        currentExpiresAt: existingExpiry,
        newPlanId: 'growth',
        durationDays: 180,
        now,
      });

      expect(period.isRenewal).toBe(false);
      expect(period.periodStart.toISOString()).toBe(now.toISOString());
      expect(period.periodEnd.getTime()).toBe(now.getTime() + 180 * 86400000);
    });

    it('automatically expires an account whose subscriptionExpiresAt has passed even if DB says active', () => {
      const now = new Date('2026-07-01T00:00:00.000Z');
      const lifecycle = evaluateSubscriptionLifecycle(
        {
          subscriptionStatus: 'active',
          subscriptionPlan: 'coexistence',
          subscriptionStartedAt: '2026-05-01T00:00:00.000Z',
          subscriptionExpiresAt: '2026-06-01T00:00:00.000Z',
          subscriptionDurationMonths: 1,
        },
        now
      );

      expect(lifecycle.isActive).toBe(false);
      expect(lifecycle.status).toBe('expired');
      expect(lifecycle.clientCategory).toBe('expired');
      expect(lifecycle.daysRemaining).toBe(0);
      expect(lifecycle.needsDbExpirySync).toBe(true);
    });

    it('identifies expiring_soon paid clients within 7 days of expiry', () => {
      const now = new Date('2026-06-26T00:00:00.000Z');
      const lifecycle = evaluateSubscriptionLifecycle(
        {
          subscriptionStatus: 'active',
          subscriptionPlan: 'growth',
          subscriptionStartedAt: '2026-06-01T00:00:00.000Z',
          subscriptionExpiresAt: '2026-07-01T00:00:00.000Z',
          subscriptionDurationMonths: 1,
        },
        now
      );

      expect(lifecycle.isActive).toBe(true);
      expect(lifecycle.status).toBe('active');
      expect(lifecycle.clientCategory).toBe('expiring_soon');
      expect(lifecycle.isExpiringSoon).toBe(true);
      expect(lifecycle.daysRemaining).toBe(5);
    });

    it('generates clean invoice numbers', () => {
      const inv = generateInvoiceNumber('order_AbC987654', new Date('2026-11-30T10:00:00.000Z'));
      expect(inv).toBe('INV-202611-987654');
    });
  });
});
