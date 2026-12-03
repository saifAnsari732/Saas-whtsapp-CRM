"use client";

import { useState, useEffect } from "react";
import { format } from "date-fns";
import { toast } from "sonner";
import { RazorpayCheckout } from "@/components/billing/razorpay-checkout";
import { TransactionHistory, Transaction } from "@/components/billing/transaction-history";
import {
  BILLING_DURATION_OPTIONS,
  calculateSubscriptionQuote,
  type BillingDurationMonths,
  type PurchasablePlan,
} from "@/lib/billing/pricing-engine";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Check, Info, X, Wallet, CreditCard, ExternalLink, Loader2, Sparkles, Shield, MessageSquare, Globe, Bot, BrainCircuit, Search, Workflow, CheckCircle2, Tag, Calendar, Clock, AlertTriangle, RefreshCw, ShieldCheck } from "lucide-react";
import { motion } from "framer-motion";
import { Input } from "@/components/ui/input";

// Default Plan data that matches landing page
const DEFAULT_PLANS = [
  {
    id: "coexistence",
    name: "Coexistence (QR Only)",
    price: 499,
    gradient: "from-sky-500 to-cyan-600",
    popular: false,
    services: [
      { name: "WhatsApp Phone QR", icon: MessageSquare, value: "Companion", included: true },
      { name: "Live Shared Inbox", icon: Globe, value: "2 Agents FREE", included: true },
      { name: "Group Broadcaster", icon: Search, value: "Direct Groups", included: true },
      { name: "Direct Number Broadcast", icon: Bot, value: "10K msg", included: true },
      { name: "Anti-Ban Smart Pacing", icon: Workflow, value: "Protected", included: true },
    ],
    features: [
      "1 WhatsApp Phone Number (QR Scan)",
      "Both Phone & CRM App Work Simultaneously",
      "Send to WhatsApp Groups & Personal Contacts",
      "No Meta Approval or Card Needed",
      "Shared Inbox for 2 Agents"
    ]
  },
  {
    id: "essential",
    name: "Essential",
    price: 699,
    gradient: "from-emerald-500 to-teal-600",
    popular: false,
    services: [
      { name: "WhatsApp API + QR", icon: MessageSquare, value: "15K msg", included: true },
      { name: "No-Code Flow Builder", icon: Bot, value: "Full Access", included: true },
      { name: "AI Chat Agent Engine", icon: BrainCircuit, value: "1K Credits", included: true },
      { name: "Team Shared Inbox", icon: Globe, value: "5 Agents FREE", included: true },
      { name: "E-Commerce Catalog", icon: Search, value: "Included", included: true },
    ],
    features: [
      "2 WhatsApp Numbers (API + QR)",
      "15,000 Messages & Contacts",
      "5 Team Agents (No per-seat fee)",
      "Flow Builder & AI Included FREE",
      "CTWA Ads & Webhooks Included"
    ]
  },
  {
    id: "growth",
    name: "Growth",
    price: 2499,
    gradient: "from-[var(--color-navy)] to-[#0f172a]",
    popular: true,
    services: [
      { name: "WhatsApp API + QR", icon: MessageSquare, value: "50K msg", included: true },
      { name: "No-Code Flow Builder", icon: Bot, value: "Advanced", included: true },
      { name: "AI Chat Agent Engine", icon: BrainCircuit, value: "10K Credits", included: true },
      { name: "Team Shared Inbox", icon: Globe, value: "15 Agents FREE", included: true },
      { name: "E-Commerce Catalog", icon: Search, value: "Shopify Sync", included: true },
      { name: "AI Automations", icon: Workflow, value: "Smart Routing", included: true },
    ],
    features: [
      "3 WhatsApp Numbers (API + QR)",
      "Developer REST API Integration",
      "Instant WhatsApp OTP Send System",
      "UNLIMITED Contacts & Attributes",
      "15 Team Agents Included FREE",
      "Smart Auto-Routing & Retargeting",
      "Carousel Click Tracking & Webhooks"
    ]
  },
  {
    id: "allinone",
    name: "All-In-One Enterprise",
    price: 2999,
    gradient: "from-purple-500 to-violet-600",
    popular: false,
    services: [
      { name: "WhatsApp API + QR", icon: MessageSquare, value: "UNLIMITED", included: true },
      { name: "No-Code Flow Builder", icon: Bot, value: "Unlimited", included: true },
      { name: "AI Chat Agent Engine", icon: BrainCircuit, value: "UNLIMITED", included: true },
      { name: "Team Shared Inbox", icon: Globe, value: "UNLIMITED Agents", included: true },
      { name: "E-Commerce Catalog", icon: Search, value: "Multi-Store", included: true },
      { name: "AI Automations", icon: Workflow, value: "Custom Hooks", included: true },
    ],
    features: [
      "UNLIMITED WhatsApp Numbers",
      "Developer REST API + Custom Webhooks",
      "High-Priority OTP & Transactional Speed",
      "UNLIMITED Contacts & Speed",
      "UNLIMITED Team Agents",
      "Number Masking & IP Whitelist",
      "Dedicated Account Manager + SLA"
    ]
  }
];

export default function BillingPage() {
  const [currentPlan, setCurrentPlan] = useState("none");
  const [trialStatus, setTrialStatus] = useState<"active" | "expired" | "none">("expired");
  const [subData, setSubData] = useState<any>(null);
  const [walletBalance, setWalletBalance] = useState(0);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [plansData, setPlansData] = useState(DEFAULT_PLANS);
  const [selectedDuration, setSelectedDuration] = useState<BillingDurationMonths>(3);
  const [isFetchingData, setIsFetchingData] = useState(true);

  // Coupon state
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<any>(null);
  const [applyingCoupon, setApplyingCoupon] = useState(false);

  // Checkout state
  const [checkoutData, setCheckoutData] = useState<{
    orderId: string;
    amount: number;
    type: 'subscription' | 'wallet_topup';
    planId?: string;
    durationMonths?: BillingDurationMonths;
    keyId?: string;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [processingPlanId, setProcessingPlanId] = useState<string | null>(null);

  const razorpayKey = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "";

  const refreshBillingData = async () => {
    try {
      const [subRes, walletRes, txRes] = await Promise.allSettled([
        fetch('/api/billing/subscription').then((res) => (res.ok ? res.json() : null)),
        fetch('/api/billing/wallet').then((res) => (res.ok ? res.json() : null)),
        fetch('/api/billing/transactions').then((res) => (res.ok ? res.json() : null)),
      ]);

      if (subRes.status === 'fulfilled' && subRes.value) {
        const s = subRes.value;
        setSubData(s);
        if (s.status === 'expired' || s.status === 'blocked' || !s.isActive) {
          setTrialStatus("expired");
          setCurrentPlan("none");
        } else if (s.status === 'trial') {
          setTrialStatus("active");
          setCurrentPlan("trial");
        } else {
          setTrialStatus("none");
          setCurrentPlan(s.plan || "essential");
        }
      }
      if (walletRes.status === 'fulfilled' && walletRes.value?.wallet) {
        setWalletBalance(Number(walletRes.value.wallet.balance) || 0);
      }
      if (txRes.status === 'fulfilled' && Array.isArray(txRes.value?.transactions)) {
        setTransactions(txRes.value.transactions);
      }
    } catch (err) {
      console.error("Failed to refresh billing data", err);
    }
  };

  useEffect(() => {
    async function fetchData() {
      try {
        const [plansRes] = await Promise.allSettled([
          fetch('/api/billing/plans').then((res) => (res.ok ? res.json() : null)),
        ]);
        if (plansRes.status === 'fulfilled' && Array.isArray(plansRes.value) && plansRes.value.length > 0) {
          const filtered = plansRes.value.filter((p: any) => p.id !== 'starter');
          if (filtered.length > 0) setPlansData(filtered);
        }
        await refreshBillingData();
      } catch (err) {
        console.error("Failed to fetch billing data, using defaults", err);
      } finally {
        setIsFetchingData(false);
      }
    }
    fetchData();
  }, []);

  const handleApplyCoupon = async () => {
    if (!couponInput.trim()) return;
    setApplyingCoupon(true);
    try {
      const res = await fetch('/api/billing/coupons/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: couponInput.trim(),
          plan_id: 'essential',
          duration_months: selectedDuration,
        }),
      });
      const data = await res.json();
      if (res.ok && data.valid) {
        setAppliedCoupon(data.coupon);
        const desc =
          data.coupon.discount_type === 'percentage'
            ? `${data.coupon.discount_value}% OFF`
            : `₹${data.coupon.discount_value} OFF`;
        toast.success(`Coupon '${data.coupon.code}' applied! (${desc})`);
      } else {
        toast.error(data.error || 'Invalid or expired coupon code');
      }
    } catch {
      toast.error('Failed to apply coupon');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const handleCreateOrder = async (amount: number, type: 'subscription' | 'wallet_topup', planId?: string) => {
    try {
      setIsLoading(true);
      if (type === 'subscription' && planId) {
        setProcessingPlanId(planId);
      }

      const res = await fetch('/api/billing/razorpay/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: type === 'wallet_topup' ? amount : undefined,
          type,
          plan_id: planId,
          duration_months: type === 'subscription' ? selectedDuration : 1,
          coupon_code: type === 'subscription' ? appliedCoupon?.code : undefined,
        }),
      });

      if (!res.ok) {
        const rawText = await res.text();
        let errMessage = `Order failed (${res.status})`;
        try {
          const errData = JSON.parse(rawText);
          errMessage = errData.error || errMessage;
        } catch {}
        throw new Error(errMessage);
      }
      const data = await res.json();

      setCheckoutData({
        orderId: data.order_id,
        amount: data.amount / 100, // Authoritative server-calculated amount (incl. GST)
        type,
        planId,
        durationMonths: selectedDuration,
        keyId: data.key_id || razorpayKey,
      });
    } catch (error: any) {
      toast.error(error.message || "Failed to initialize payment");
      console.error(error);
    } finally {
      setIsLoading(false);
      setProcessingPlanId(null);
    }
  };

  const handlePaymentSuccess = async (paymentId: string, signature: string) => {
    if (!checkoutData) return;

    try {
      const res = await fetch('/api/billing/razorpay/verify-payment', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          razorpay_order_id: checkoutData.orderId,
          razorpay_payment_id: paymentId,
          razorpay_signature: signature,
        }),
      });

      const vData = await res.json();
      if (!res.ok || !vData.success) {
        throw new Error(vData.error || "Payment signature verification failed");
      }

      toast.success(
        vData.invoice_number
          ? `Payment verified! Invoice ${vData.invoice_number} generated.`
          : "Payment verified and plan activated!"
      );

      await refreshBillingData();
    } catch (error: any) {
      toast.error(error?.message || "Payment verification failed. Please contact support.");
      console.error(error);
    } finally {
      setCheckoutData(null);
    }
  };

  const formatDateDisplay = (val?: string | null) => {
    if (!val) return "—";
    const d = new Date(val);
    return isNaN(d.getTime()) ? "—" : format(d, "dd MMM yyyy");
  };

  if (isFetchingData) {
    return (
      <div className="flex h-[80vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="container mx-auto py-4 px-4 max-w-[1300px] space-y-6">
      
      {/* 1. Trial / Subscription Status Banner & What You Can Do */}
      <section className="space-y-4">
        {trialStatus === "active" && (
          <div className="bg-gradient-to-r from-emerald-600 via-teal-600 to-emerald-700 text-white p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-md border border-emerald-500/30">
            <div className="flex items-start md:items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-md shadow-inner">
                <Sparkles className="h-5 w-5 text-yellow-300" />
              </div>
              <div>
                <h3 className="font-bold text-sm md:text-base">
                  🎉 {(subData?.daysRemaining ?? 0) > 5 ? 'Extended Free Trial Active!' : 'Free Trial Active!'} (All Features Unlocked)
                </h3>
                <p className="text-xs text-emerald-100">
                  You have full unlimited access to Bulk Broadcasts, WhatsApp Cloud API, QR Coexistence, Automations, AI & Shared Inbox ({subData?.daysRemaining ?? 5} days remaining).
                </p>
              </div>
            </div>
            <Button 
              variant="secondary" 
              className="bg-white text-emerald-800 hover:bg-emerald-50 font-extrabold text-xs h-8 shadow-sm shrink-0" 
              onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
            >
              Choose a Plan →
            </Button>
          </div>
        )}
        
        {trialStatus === "expired" && (
          <div className="bg-gradient-to-r from-red-600 via-rose-600 to-red-700 text-white p-4 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-md border border-red-500/30">
            <div className="flex items-start md:items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/20 backdrop-blur-md shadow-inner">
                <Shield className="h-5 w-5 text-yellow-300" />
              </div>
              <div>
                <h3 className="font-bold text-sm md:text-base">⚠️ Your 5-Day Free Trial Has Ended</h3>
                <p className="text-xs text-red-100">
                  All messaging, broadcasts, automations & coexistence actions are currently locked. Upgrade to an active plan below to resume messaging.
                </p>
              </div>
            </div>
            <Button 
              variant="secondary" 
              className="bg-white text-red-700 hover:bg-red-50 font-extrabold text-xs h-8 shadow-sm shrink-0" 
              onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
            >
              Upgrade Plan Now →
            </Button>
          </div>
        )}

        {trialStatus === "none" && (
          <div className={`border text-foreground p-4 sm:p-5 rounded-2xl shadow-sm ${
            subData?.isExpiringSoon
              ? 'bg-gradient-to-r from-amber-50 via-white to-orange-50 border-amber-300'
              : 'bg-gradient-to-r from-blue-50/70 via-white to-emerald-50/50 border-blue-200/80'
          }`}>
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                  subData?.isExpiringSoon ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-800'
                }`}>
                  {subData?.isExpiringSoon ? <AlertTriangle className="h-5 w-5" /> : <ShieldCheck className="h-5 w-5" />}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-bold text-base capitalize">Active Plan: {currentPlan}</h3>
                    <Badge className={subData?.isExpiringSoon ? "bg-amber-500 text-white" : "bg-emerald-600 text-white"}>
                      {subData?.isExpiringSoon ? "Expiring Soon" : "Active"}
                    </Badge>
                    {subData?.durationMonths && (
                      <Badge variant="outline" className="text-xs font-bold border-blue-200 bg-blue-50 text-blue-800">
                        {subData.durationMonths === 12 ? "1 Year Term" : `${subData.durationMonths} Month${subData.durationMonths > 1 ? "s" : ""} Term`}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">
                    Full paid access to your plan features. Renewing early automatically extends from your current expiry date.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                className="bg-blue-800 hover:bg-blue-900 text-white font-bold text-xs rounded-xl shrink-0"
                onClick={() => document.getElementById("pricing")?.scrollIntoView({ behavior: "smooth" })}
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
                Extend / Upgrade Plan
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-4 border-t border-slate-200/80 text-xs">
              <div className="rounded-xl bg-white/80 border border-slate-200/70 p-2.5">
                <div className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-blue-700" /> Start Date
                </div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {formatDateDisplay(subData?.subscriptionStartedAt)}
                </div>
              </div>
              <div className="rounded-xl bg-white/80 border border-slate-200/70 p-2.5">
                <div className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3 w-3 text-rose-600" /> Expiry Date
                </div>
                <div className="font-bold text-slate-900 mt-0.5">
                  {formatDateDisplay(subData?.subscriptionExpiresAt)}
                </div>
              </div>
              <div className="rounded-xl bg-white/80 border border-slate-200/70 p-2.5">
                <div className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground flex items-center gap-1">
                  <Clock className="h-3 w-3 text-emerald-600" /> Days Remaining
                </div>
                <div className={`font-extrabold mt-0.5 ${subData?.isExpiringSoon ? 'text-amber-600' : 'text-emerald-700'}`}>
                  {subData?.daysRemaining ?? 0} Days Left
                </div>
              </div>
              <div className="rounded-xl bg-white/80 border border-slate-200/70 p-2.5">
                <div className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">
                  Latest Invoice
                </div>
                <div className="font-mono font-bold text-slate-900 mt-0.5 truncate">
                  {subData?.lastInvoiceNumber || "—"}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Feature Permissions / What You Can Do Card */}
        <div className="bg-card rounded-2xl border border-border/70 p-4 sm:p-5 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-border/60 pb-3 mb-3">
            <div>
              <h3 className="text-sm font-bold text-foreground">Your Plan Capabilities & Feature Permissions</h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {trialStatus === 'expired'
                  ? 'Your 5-day free trial has expired. All features below are currently locked until you purchase a plan.'
                  : 'Summary of what features your account can access under this tier.'}
              </p>
            </div>
            <span className={`text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-md self-start sm:self-auto ${
              trialStatus === 'expired'
                ? 'bg-red-500/10 text-red-600 dark:text-red-400 border border-red-500/20'
                : 'bg-primary/10 text-primary'
            }`}>
              Tier: {trialStatus === 'active' ? '5-Day Full Trial' : trialStatus === 'expired' ? 'Trial Expired — Locked' : currentPlan}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-xs">
            {[
              { label: 'Meta Cloud API', enabled: trialStatus !== 'expired' },
              { label: 'QR Coexistence', enabled: trialStatus !== 'expired' && (trialStatus === 'active' || currentPlan !== 'starter') },
              { label: 'Live Shared Inbox', enabled: trialStatus !== 'expired' },
              { label: 'Bulk Broadcasts', enabled: trialStatus !== 'expired' && (trialStatus === 'active' || currentPlan !== 'starter') },
              { label: 'Automations', enabled: trialStatus !== 'expired' && (trialStatus === 'active' || currentPlan !== 'starter') },
              { label: 'Visual Flow Builder', enabled: trialStatus !== 'expired' && (trialStatus === 'active' || currentPlan === 'essential' || currentPlan === 'growth' || currentPlan === 'all-in-one' || currentPlan === 'allinone') },
              { label: 'AI Smart Reply', enabled: trialStatus !== 'expired' && (trialStatus === 'active' || currentPlan === 'essential' || currentPlan === 'growth' || currentPlan === 'all-in-one' || currentPlan === 'allinone') },
              { label: 'Contacts Management', enabled: trialStatus !== 'expired' },
            ].map((feat) => (
              <div
                key={feat.label}
                className={`flex items-center gap-2 p-2 rounded-xl border ${
                  feat.enabled
                    ? 'bg-muted/40 border-border/50 text-foreground'
                    : 'bg-red-500/5 border-dashed border-red-500/30 text-muted-foreground opacity-75'
                }`}
              >
                {feat.enabled ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                ) : (
                  <X className="h-3.5 w-3.5 text-red-500 shrink-0" />
                )}
                <span className="font-medium text-xs">{feat.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Coupon Code Entry Section */}
      <div className="bg-card border border-border/80 rounded-2xl p-4 shadow-sm max-w-lg mx-auto space-y-2">
        <div className="flex items-center gap-2">
          <Tag className="h-4 w-4 text-emerald-600" />
          <h3 className="font-extrabold text-xs text-foreground">Have a Promo or Coupon Code?</h3>
        </div>
        <div className="flex items-center gap-2">
          <Input 
            placeholder="Enter Coupon Code (e.g. SAVE50)" 
            value={couponInput}
            onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
            className="h-9 text-xs font-mono font-bold uppercase tracking-wider rounded-xl"
          />
          <Button 
            onClick={handleApplyCoupon} 
            disabled={applyingCoupon || !couponInput.trim()}
            className="h-9 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm shrink-0 rounded-xl"
          >
            {applyingCoupon ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Apply Coupon"}
          </Button>
        </div>
        {appliedCoupon && (
          <div className="flex items-center justify-between p-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 text-xs font-bold">
            <span>✓ Coupon '{appliedCoupon.code}' Applied! ({appliedCoupon.discount_type === 'percentage' ? `${appliedCoupon.discount_value}% OFF` : `₹${appliedCoupon.discount_value} OFF`})</span>
            <button onClick={() => setAppliedCoupon(null)} className="text-red-500 hover:underline">Remove</button>
          </div>
        )}
      </div>

      {/* 3. Pricing Plans Section (AiSensy Pure-White Card Architecture) */}
      <section id="pricing" className="space-y-6 relative font-sans">
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#F4F9F5] border border-[#E2EFE7] text-[#157A39] text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5 text-[#03CF65]" />
            <span>WhatsApp Business API &amp; Coexistence Plans</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#0C1116]">
            Simple, transparent <span className="text-[#03CF65]">pricing</span>
          </h2>
          <p className="text-[#5A6B65] text-sm max-w-xl mx-auto">
            Choose your plan and billing duration. Save up to <strong className="text-[#157A39]">15%</strong> on multi-month plans.
          </p>

          {/* Segmented Duration Selector: 1M (0%), 3M (5%), 6M (10%), 12M (15%) */}
          <div className="pt-2 flex justify-center">
            <div className="inline-flex flex-wrap items-center justify-center gap-1 p-1 rounded-full bg-[#F7F9F8] border border-[#E0E0E0]">
              {BILLING_DURATION_OPTIONS.map((opt) => {
                const isSelected = selectedDuration === opt.months;
                return (
                  <button
                    key={opt.months}
                    type="button"
                    onClick={() => setSelectedDuration(opt.months)}
                    className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                      isSelected
                        ? "bg-white text-[#0C1116] shadow-xs font-bold"
                        : "text-[#5A6B65] hover:text-[#0C1116]"
                    }`}
                  >
                    <span>{opt.label}</span>
                    {opt.badge && (
                      <span
                        className={`text-[10px] font-extrabold ${
                          isSelected ? "text-[#157A39]" : "text-[#047857]"
                        }`}
                      >
                        {opt.badge.toUpperCase()}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch pt-4 max-w-7xl mx-auto">
          {plansData.map((plan, i) => {
            const isCurrentPlan = currentPlan === plan.id && trialStatus === "none";
            const planKey = (plan.id === "all-in-one" ? "allinone" : plan.id) as PurchasablePlan["id"];
            const quote = calculateSubscriptionQuote(
              planKey in { coexistence: 1, essential: 1, growth: 1, allinone: 1 } ? planKey : "essential",
              selectedDuration,
              appliedCoupon
                ? {
                    code: appliedCoupon.code,
                    discount_type: appliedCoupon.discount_type,
                    discount_value: Number(appliedCoupon.discount_value),
                  }
                : null
            );

            const subtitleByPlan: Record<string, string> = {
              coexistence: "Keep phone WhatsApp + CRM synced",
              essential: "Get started fast with Official API",
              growth: "Growth Marketer & API Automation",
              allinone: "Expert Marketer & Unlimited Scale",
              "all-in-one": "Expert Marketer & Unlimited Scale",
            };
            const isQrOnly = plan.id === "coexistence";

            return (
              <motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06, duration: 0.25 }}
                className={`relative flex flex-col h-full rounded-2xl bg-white p-6 transition-all duration-200 hover:-translate-y-1 ${
                  plan.popular
                    ? "border-2 border-[#03CF65] shadow-[0_18px_44px_-14px_rgba(3,207,101,0.28)] z-10"
                    : "border border-[#E2E8F0] shadow-[0_10px_30px_-14px_rgba(0,0,0,0.08)] hover:border-[#03CF65]/60 hover:shadow-[0_18px_36px_-16px_rgba(0,0,0,0.12)]"
                }`}
              >
                {/* Floating ★ MOST POPULAR Badge */}
                {plan.popular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-20">
                    <span className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-[#03CF65] text-white text-[10px] font-extrabold uppercase tracking-wider shadow-sm whitespace-nowrap">
                      ★ Most Popular
                    </span>
                  </div>
                )}

                {/* Title & Subtitle */}
                <div className="mb-4">
                  <div className="flex items-center gap-1.5 mb-1">
                    <h3 className="text-[18px] font-bold font-heading text-[#0C1116] tracking-tight">
                      {plan.name}
                    </h3>
                    <Info className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  </div>
                  <p className="text-xs font-semibold text-[#157A39]">
                    {subtitleByPlan[plan.id] || "WhatsApp CRM Plan"}
                  </p>
                </div>

                {/* Price + Duration + GST Summary */}
                <div className="mb-5">
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    <span className="text-[30px] font-extrabold tracking-tight text-[#0C1116] leading-none">
                      ₹{Math.round(quote.subtotalRupees).toLocaleString()}
                    </span>
                    {quote.totalDiscountRupees > 0 && (
                      <span className="text-xs font-bold line-through text-slate-400">
                        ₹{Math.round(quote.grossRupees).toLocaleString()}
                      </span>
                    )}
                    <span className="text-xs font-medium text-[#6B747C]">
                      / {quote.durationLabel}
                    </span>
                  </div>

                  <div className="mt-1.5 space-y-1.5 text-[11px] text-[#6B747C] font-medium">
                    <div>
                      Effective ₹{quote.effectiveMonthlyRupees.toLocaleString()}/mo + 18% GST (₹{Math.round(quote.totalRupees).toLocaleString()} total)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {quote.durationDiscountPercent > 0 && (
                        <span className="inline-block bg-[#E3F6E9] text-[#157A39] text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                          {quote.durationDiscountPercent}% SAVE (₹{Math.round(quote.durationDiscountRupees).toLocaleString()})
                        </span>
                      )}
                      {appliedCoupon && quote.couponDiscountRupees > 0 && (
                        <span className="inline-block bg-amber-100 text-amber-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full">
                          +₹{Math.round(quote.couponDiscountRupees).toLocaleString()} ({appliedCoupon.code})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Active Plan Banner + Emerald CTA Button */}
                {isCurrentPlan && (
                  <div className="w-full mb-2.5 py-1 bg-[#E3F6E9] text-[#157A39] text-center text-[11px] font-bold rounded-lg border border-[#03CF65]/30">
                    ✓ Active Current Plan
                  </div>
                )}

                <Button
                  className="w-full h-10 rounded-lg text-xs font-bold bg-[#03CF65] hover:bg-[#02B659] text-white shadow-xs transition-colors mb-5 border-none cursor-pointer"
                  onClick={() => handleCreateOrder(quote.totalRupees, 'subscription', plan.id)}
                  disabled={isLoading}
                >
                  {processingPlanId === plan.id ? (
                    <><Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" /> Processing...</>
                  ) : isCurrentPlan ? (
                    `Extend +${quote.durationLabel}`
                  ) : (
                    `Select ${quote.durationLabel}`
                  )}
                </Button>

                {/* Soft Mint Official Meta Rates Inset Box */}
                <div className="rounded-xl bg-[#F4F9F5] border border-[#E2EFE7] p-3 mb-5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#5A6B65] mb-2">
                    <span>{isQrOnly ? "QR COEXISTENCE RATES" : "OFFICIAL META RATES (0% MARKUP)"}</span>
                    <Info className="w-3 h-3 text-slate-400 shrink-0" />
                  </div>
                  {isQrOnly ? (
                    <div className="space-y-1 text-[11px]">
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>WhatsApp Web Sync</span>
                        <span className="font-bold text-[#0C1116]">₹0 / msg</span>
                      </div>
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>Group Broadcasts</span>
                        <span className="font-bold text-[#0C1116]">₹0 / msg</span>
                      </div>
                      <p className="pt-1 text-[10px] font-semibold text-[#157A39]">
                        Zero per-message Meta fees on linked WhatsApp number
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1 text-[11px]">
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>Marketing</span>
                        <span className="font-bold text-[#0C1116]">₹0.8631</span>
                      </div>
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>Utility &amp; Auth</span>
                        <span className="font-bold text-[#0C1116]">₹0.1150</span>
                      </div>
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>Service</span>
                        <span className="font-bold text-[#0C1116]">₹0.1150</span>
                      </div>
                      <p className="pt-1 text-[10px] font-semibold text-[#157A39]">
                        First 1,000 Service messages/mo FREE
                      </p>
                    </div>
                  )}
                </div>

                {/* Services Included */}
                <div className="space-y-1.5 mb-5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#5A6B65] mb-1.5">
                    SERVICES INCLUDED
                  </div>
                  {plan.services.map((svc, j) => {
                    const Icon = svc.icon;
                    return (
                      <div key={j} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0 text-xs">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Icon className="w-3.5 h-3.5 text-[#03CF65] shrink-0" />
                          <span className="font-medium text-[#444C54] text-xs truncate">{svc.name}</span>
                        </div>
                        {svc.included ? (
                          <span className="bg-[#E3F6E9] text-[#157A39] font-bold text-[10px] px-2 py-0.5 rounded-full shrink-0">
                            {svc.value}
                          </span>
                        ) : (
                          <span className="font-normal text-[10px] text-slate-400 shrink-0">
                            Not included
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Additional Features */}
                <div className="mt-auto pt-3 border-t border-slate-100">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#5A6B65] mb-2">
                    FEATURES
                  </div>
                  <ul className="space-y-2">
                    {plan.features.map((feat, j) => (
                      <li key={j} className="flex items-start gap-2 text-xs">
                        <Check className="h-3.5 w-3.5 text-[#03CF65] stroke-[3] shrink-0 mt-0.5" />
                        <span className="font-medium leading-snug text-[#444C54] text-[11px]">
                          {feat}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 3. Messaging Wallet Section */}
      <section className="space-y-6 mt-12">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Messaging Wallet</h2>
          <p className="text-muted-foreground">Top up your wallet to send broadcast messages and beyond-plan messages.</p>
        </div>
        
        <div className="grid md:grid-cols-2 gap-8">
          <Card className="bg-slate-50 border-slate-200 rounded-2xl overflow-hidden">
            <CardHeader className="bg-slate-100/50 pb-4">
              <CardTitle className="flex items-center gap-2 text-slate-700 text-lg">
                <Wallet className="h-5 w-5 text-[#128C7E]" /> Current Balance
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              <div className="text-5xl font-extrabold text-slate-900 tracking-tight">₹{walletBalance.toFixed(2)}</div>
              <p className="text-muted-foreground mt-2 font-medium">Available for messaging charges</p>
            </CardContent>
            <CardFooter>
              <Button 
                onClick={() => handleCreateOrder(500, 'wallet_topup')} 
                className="w-full bg-[#25D366] hover:bg-[#128C7E] text-white font-semibold text-lg py-6 rounded-xl shadow-md"
                disabled={isLoading}
              >
                Recharge Wallet
              </Button>
            </CardFooter>
          </Card>
          
          <Card className="rounded-2xl shadow-sm border-slate-200">
            <CardHeader className="pb-4">
              <CardTitle className="text-lg">Quick Recharge</CardTitle>
              <CardDescription>Select an amount to instantly top up your wallet</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                {[10, 500, 1000, 2000].map(amount => (
                  <Button 
                    key={amount} 
                    variant="outline" 
                    onClick={() => handleCreateOrder(amount, 'wallet_topup')} 
                    disabled={isLoading}
                    className="h-auto py-5 text-lg font-semibold hover:border-[#25D366] hover:text-[#128C7E] rounded-xl transition-colors"
                  >
                    ₹{amount}
                  </Button>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 4. Payment Methods Row */}
      <section className="space-y-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Payment Methods</h2>
          <p className="text-muted-foreground">We support multiple secure ways to pay for your plan and wallet.</p>
        </div>
        
        <div className="grid md:grid-cols-3 gap-6">
          <Card className="rounded-2xl border-slate-200 shadow-sm">
            <CardContent className="pt-8 flex flex-col items-center text-center space-y-4">
              <div className="h-14 w-14 rounded-full bg-blue-50 flex items-center justify-center border border-blue-100">
                <CreditCard className="h-7 w-7 text-blue-600" />
              </div>
              <div>
                <h3 className="font-semibold text-lg text-slate-900">Razorpay</h3>
                <p className="text-sm text-muted-foreground mt-1">Pay securely via UPI, Cards, or Net Banking.</p>
              </div>
            </CardContent>
          </Card>
          
          <Card className="rounded-2xl cursor-pointer hover:border-emerald-500 hover:shadow-md transition-all group shadow-sm border-slate-200" onClick={() => window.open('https://business.facebook.com/wa/manage/billing', '_blank')}>
            <CardContent className="pt-8 flex flex-col items-center text-center space-y-4">
              <div className="h-14 w-14 rounded-full bg-emerald-50 flex items-center justify-center border border-emerald-100 group-hover:bg-emerald-100 transition-colors">
                <ExternalLink className="h-7 w-7 text-[#25D366]" />
              </div>
              <div>
                <h3 className="font-semibold text-lg text-slate-900">Meta Direct</h3>
                <p className="text-sm text-muted-foreground mt-1">Pay WhatsApp conversation charges directly to Meta.</p>
              </div>
            </CardContent>
          </Card>
          
          <Card className="rounded-2xl border-slate-200 shadow-sm">
            <CardContent className="pt-8 flex flex-col items-center text-center space-y-4">
              <div className="h-14 w-14 rounded-full bg-orange-50 flex items-center justify-center border border-orange-100">
                <Shield className="h-7 w-7 text-orange-500" />
              </div>
              <div>
                <h3 className="font-semibold text-lg text-slate-900">Manual Payment</h3>
                <p className="text-sm text-muted-foreground mt-1">Contact support for direct bank transfer details.</p>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 5. Transaction History */}
      <section className="space-y-6 pt-6">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-slate-900">Transaction History</h2>
          <p className="text-muted-foreground">View your recent payments and wallet deductions.</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
          <TransactionHistory transactions={transactions} />
        </div>
      </section>

      {/* Razorpay Checkout Modal */}
      {checkoutData && (
        <RazorpayCheckout
          orderId={checkoutData.orderId}
          amount={checkoutData.amount}
          currency="INR"
          keyId={checkoutData.keyId || razorpayKey}
          onSuccess={handlePaymentSuccess}
          onClose={() => setCheckoutData(null)}
        />
      )}
    </div>
  );
}
