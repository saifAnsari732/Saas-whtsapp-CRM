"use client";

import { useState } from "react";
import {
  Check,
  Info,
  Sparkles,
  GitBranch,
  BrainCircuit,
  ArrowRight,
  Zap,
} from "lucide-react";
import Link from "next/link";

type BillingCycle = "monthly" | "quarterly" | "yearly";

interface Plan {
  id: string;
  name: string;
  tagline: string;
  monthlyInr: number;
  monthlyUsd: number;
  popular: boolean;
  isQrOnly?: boolean;
  ctaLabel: string;
  introFeature?: string;
  features: string[];
}

const plans: Plan[] = [
  {
    id: "coexistence",
    name: "Coexistence (QR Only)",
    tagline: "Keep phone WhatsApp + CRM synced",
    monthlyInr: 499,
    monthlyUsd: 7,
    popular: false,
    isQrOnly: true,
    ctaLabel: "Start Free Trial",
    features: [
      "1 WhatsApp Phone Number (QR Scan)",
      "Phone & CRM Work Simultaneously",
      "10,000 Direct Messages & Groups",
      "Live Shared Inbox (2 Agents FREE)",
      "Anti-Ban Smart Pacing Protection",
      "No Meta Approval or Card Needed",
      "AI Auto-Reply Ready (Low-Cost Add-on)",
    ],
  },
  {
    id: "essential",
    name: "Essential",
    tagline: "Get started fast with Official API",
    monthlyInr: 699,
    monthlyUsd: 9,
    popular: false,
    ctaLabel: "Start for FREE",
    introFeature: "All Coexistence features, plus:",
    features: [
      "2 WhatsApp Numbers (API + QR)",
      "15,000 Messages & Contacts",
      "5 Team Agents Included FREE",
      "No-Code Chatbot Flow Builder Included",
      "AI Chat Agent Engine (1K Credits)",
      "Click-to-WhatsApp Ads & Webhooks",
      "WhatsApp E-Commerce Catalog",
      "Template Approval & Sync Manager",
    ],
  },
  {
    id: "growth",
    name: "Growth",
    tagline: "Growth Marketer & API Automation",
    monthlyInr: 2499,
    monthlyUsd: 29,
    popular: true,
    ctaLabel: "Start for FREE",
    introFeature: "All Essential features, plus:",
    features: [
      "3 WhatsApp Numbers (API + QR)",
      "50,000 Messages • UNLIMITED Contacts",
      "15 Team Agents Included FREE",
      "Advanced Flow Builder & Smart Routing",
      "AI Chat Agent Engine (10K Credits)",
      "Developer REST API + OTP System",
      "Shopify Sync & Retargeting Campaigns",
      "Carousel Click Tracking & Webhooks",
      "Auto-Retry & Follow-up Sequences",
    ],
  },
  {
    id: "all-in-one",
    name: "All-In-One Enterprise",
    tagline: "Expert Marketer & Unlimited Scale",
    monthlyInr: 2999,
    monthlyUsd: 35,
    popular: false,
    ctaLabel: "Start for FREE",
    introFeature: "All Growth features, plus:",
    features: [
      "UNLIMITED WhatsApp Numbers",
      "UNLIMITED Messages & Speed",
      "UNLIMITED Team Agents (Zero Seat Fee)",
      "UNLIMITED Flow Builder & AI Agent",
      "High-Priority OTP & Transactional API",
      "Multi-Store Catalog + Custom Webhooks",
      "Number Masking & IP Allowlist WAF",
      "Audit Logs, RBAC & Priority Support",
      "Dedicated Account Manager + SLA",
    ],
  },
];

function computeDiscountedMonthly(base: number, cycle: BillingCycle): number {
  if (cycle === "quarterly") return Math.round(base * 0.95);
  if (cycle === "yearly") return Math.round(base * 0.9);
  return base;
}

export default function PricingSection() {
  const [cycle, setCycle] = useState<BillingCycle>("monthly");
  const [currency, setCurrency] = useState<"INR" | "USD">("INR");

  const symbol = currency === "INR" ? "₹" : "$";
  const billingNote =
    cycle === "monthly"
      ? "Billed monthly"
      : cycle === "quarterly"
      ? "Billed quarterly (Save 5%)"
      : "Billed yearly (Save 10%)";

  return (
    <section id="pricing" className="py-16 lg:py-20 bg-white relative overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Top Heading Area (AiSensy Clean Centered Style) */}
        <div className="text-center max-w-3xl mx-auto mb-10">
          <div className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#F4F9F5] border border-[#E2EFE7] text-[#047857] text-xs font-semibold mb-4">
            <Sparkles className="w-3.5 h-3.5 text-[#03CF65]" />
            <span>WhatsApp Business API &amp; Coexistence Pricing Plans</span>
          </div>

          <h2 className="text-3xl sm:text-4xl lg:text-[42px] font-heading font-extrabold text-[#0C1116] leading-[1.15] tracking-tight mb-3">
            Simple &amp; Transparent{" "}
            <span className="text-[#03CF65]">Pricing Plans</span>
          </h2>
          <p className="text-sm sm:text-base text-[#5A6B65]">
            Monthly / Quarterly / Yearly Subscription &nbsp;|&nbsp; Chatbot &amp; AI Included — No ₹2,500+ Add-On Traps
          </p>

          {/* Segmented Billing Pill + Inline Currency Toggle */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <div className="inline-flex items-center p-1 rounded-full bg-[#F7F9F8] border border-[#E0E0E0]">
              <button
                type="button"
                onClick={() => setCycle("monthly")}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  cycle === "monthly"
                    ? "bg-white text-[#0C1116] shadow-xs font-bold"
                    : "text-[#5A6B65] hover:text-[#0C1116]"
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setCycle("quarterly")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  cycle === "quarterly"
                    ? "bg-white text-[#0C1116] shadow-xs font-bold"
                    : "text-[#5A6B65] hover:text-[#0C1116]"
                }`}
              >
                <span>Quarterly</span>
                <span className="text-[10px] font-extrabold text-[#157A39]">SAVE 5%</span>
              </button>
              <button
                type="button"
                onClick={() => setCycle("yearly")}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all cursor-pointer ${
                  cycle === "yearly"
                    ? "bg-white text-[#0C1116] shadow-xs font-bold"
                    : "text-[#5A6B65] hover:text-[#0C1116]"
                }`}
              >
                <span>Yearly</span>
                <span className="text-[10px] font-extrabold text-[#157A39]">SAVE 10%</span>
              </button>
            </div>

            <div className="inline-flex items-center p-1 rounded-full bg-[#F7F9F8] border border-[#E0E0E0]">
              <button
                type="button"
                onClick={() => setCurrency("INR")}
                className={`px-3 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  currency === "INR"
                    ? "bg-white text-[#0C1116] shadow-xs"
                    : "text-[#5A6B65] hover:text-[#0C1116]"
                }`}
              >
                ₹ INR
              </button>
              <button
                type="button"
                onClick={() => setCurrency("USD")}
                className={`px-3 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  currency === "USD"
                    ? "bg-white text-[#0C1116] shadow-xs"
                    : "text-[#5A6B65] hover:text-[#0C1116]"
                }`}
              >
                $ USD
              </button>
            </div>
          </div>
        </div>

        {/* 4 Pure-White Pricing Cards (AiSensy Card Architecture) */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch pt-4">
          {plans.map((plan) => {
            const basePrice = currency === "INR" ? plan.monthlyInr : plan.monthlyUsd;
            const effectiveMonthly = computeDiscountedMonthly(basePrice, cycle);

            return (
              <div
                key={plan.id}
                className={`relative bg-white rounded-2xl p-6 flex flex-col transition-all duration-200 hover:-translate-y-1 ${
                  plan.popular
                    ? "border-2 border-[#03CF65] shadow-[0_18px_44px_-14px_rgba(3,207,101,0.28)]"
                    : "border border-[#E2E8F0] shadow-[0_10px_30px_-14px_rgba(0,0,0,0.08)] hover:border-[#03CF65]/60 hover:shadow-[0_18px_36px_-16px_rgba(0,0,0,0.12)]"
                }`}
              >
                {/* Floating ★ MOST POPULAR Pill */}
                {plan.popular && (
                  <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 z-10">
                    <span className="inline-flex items-center gap-1 px-3.5 py-1 rounded-full bg-[#03CF65] text-white text-[10px] font-extrabold uppercase tracking-wider shadow-sm whitespace-nowrap">
                      ★ Most Popular
                    </span>
                  </div>
                )}

                {/* Card Title + Subtitle */}
                <div className="mb-4">
                  <div className="flex items-center gap-1.5 mb-1">
                    <h3 className="text-[18px] font-bold text-[#0C1116] font-heading tracking-tight">
                      {plan.name}
                    </h3>
                    <Info className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                  </div>
                  <p className="text-xs font-semibold text-[#157A39]">
                    {plan.tagline}
                  </p>
                </div>

                {/* Price + Billing Cycle Note */}
                <div className="mb-5">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-[30px] sm:text-[32px] font-extrabold text-[#0C1116] tracking-tight leading-none">
                      {symbol}
                      {effectiveMonthly.toLocaleString()}
                    </span>
                    <span className="text-xs font-medium text-[#6B747C]">
                      / month
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] font-medium text-[#6B747C]">
                    {billingNote}
                  </p>
                </div>

                {/* Primary Green CTA Button (Consistent on Every Card) */}
                <Link
                  href={`/signup?plan=${plan.id}`}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#03CF65] hover:bg-[#02B659] text-white font-bold text-sm text-center transition-colors shadow-xs mb-5 block"
                >
                  {plan.ctaLabel}
                </Link>

                {/* Soft Mint Official Meta Rates Inset Box */}
                <div className="rounded-xl bg-[#F4F9F5] border border-[#E2EFE7] p-3.5 mb-6">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#5A6B65] mb-2.5">
                    <span>{plan.isQrOnly ? "QR COEXISTENCE RATES" : "OFFICIAL META RATES (0% MARKUP)"}</span>
                    <Info className="w-3 h-3 text-slate-400 shrink-0" />
                  </div>

                  {plan.isQrOnly ? (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>WhatsApp Web Sync</span>
                        <span className="font-bold text-[#0C1116]">₹0 / msg</span>
                      </div>
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>Group Broadcasts</span>
                        <span className="font-bold text-[#0C1116]">₹0 / msg</span>
                      </div>
                      <p className="pt-1.5 text-[11px] font-semibold text-[#157A39] leading-snug">
                        Zero per-message Meta fees on linked WhatsApp number
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>Marketing</span>
                        <span className="font-bold text-[#0C1116]">
                          {currency === "INR" ? "₹0.8631" : "$0.0107"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>Utility</span>
                        <span className="font-bold text-[#0C1116]">
                          {currency === "INR" ? "₹0.1150" : "$0.0014"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>Authentication</span>
                        <span className="font-bold text-[#0C1116]">
                          {currency === "INR" ? "₹0.1150" : "$0.0014"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[#444C54]">
                        <span>Service</span>
                        <span className="font-bold text-[#0C1116]">
                          {currency === "INR" ? "₹0.1150" : "$0.0014"}
                        </span>
                      </div>
                      <p className="pt-1.5 text-[11px] font-semibold text-[#157A39] leading-snug">
                        First 1,000 Service messages every month are FREE
                      </p>
                    </div>
                  )}
                </div>

                {/* Features List with Green Checkmarks */}
                <div className="flex-1">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#5A6B65] mb-3">
                    FEATURES
                  </div>

                  {plan.introFeature && (
                    <p className="text-xs font-bold text-[#0C1116] mb-2.5 flex items-start gap-2">
                      <Check className="w-3.5 h-3.5 text-[#03CF65] stroke-[3] shrink-0 mt-0.5" />
                      <span>{plan.introFeature}</span>
                    </p>
                  )}

                  <ul className="space-y-2.5">
                    {plan.features.map((feat, idx) => (
                      <li
                        key={idx}
                        className="flex items-start gap-2 text-xs text-[#444C54] font-medium leading-relaxed"
                      >
                        <Check className="w-3.5 h-3.5 text-[#03CF65] stroke-[3] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>

        {/* Affordable Chatbot & AI Automation Add-Ons Bar (Clean AiSensy Add-on Card Styling) */}
        <div className="mt-12 rounded-2xl border border-[#E2EFE7] bg-[#F4F9F5] p-6 sm:p-7">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E3F6E9] text-[#157A39] text-[11px] font-extrabold uppercase tracking-wider mb-2">
                <Zap className="w-3 h-3 text-[#03CF65] fill-current" />
                Low-Cost Chatbot &amp; AI Power-Ups
              </span>
              <h3 className="text-xl font-heading font-extrabold text-[#0C1116]">
                Included FREE in Growth &amp; Enterprise — or add to Starter plans at up to{" "}
                <span className="text-[#157A39]">84% lower cost</span>
              </h3>
            </div>
            <Link
              href="/signup"
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#03CF65] hover:bg-[#02B659] text-white font-bold text-xs shrink-0 transition-colors"
            >
              <span>Get Started</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white rounded-xl border border-[#E2EFE7] p-5 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#E3F6E9] text-[#157A39] flex items-center justify-center shrink-0">
                  <GitBranch className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-[#0C1116]">
                      Drag &amp; Drop Chatbot Flow Builder Pro
                    </h4>
                    <span className="px-2 py-0.5 rounded-full bg-[#E3F6E9] text-[#157A39] text-[10px] font-bold">
                      SAVE 84%
                    </span>
                  </div>
                  <p className="text-xs text-[#5A6B65] mt-1">
                    Visual multi-step flows, keyword triggers, interactive buttons &amp; CRM webhooks (instead of ₹2,500/mo on AiSensy).
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-extrabold text-[#0C1116]">
                  {currency === "INR" ? "₹399" : "$5"}
                  <span className="text-xs font-medium text-[#6B747C]">/mo</span>
                </div>
                <div className="text-[11px] text-slate-400 line-through">
                  {currency === "INR" ? "₹2,500/mo" : "$80/mo"}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#E2EFE7] p-5 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#E3F6E9] text-[#157A39] flex items-center justify-center shrink-0">
                  <BrainCircuit className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-bold text-[#0C1116]">
                      AI Chat Agent &amp; Follow-Up Booster
                    </h4>
                    <span className="px-2 py-0.5 rounded-full bg-[#E3F6E9] text-[#157A39] text-[10px] font-bold">
                      SAVE 78%
                    </span>
                  </div>
                  <p className="text-xs text-[#5A6B65] mt-1">
                    +5,000 extra AI replies/mo + automated follow-ups for Cloud API &amp; QR Coexistence (vs ₹1,350/mo on AiSensy).
                  </p>
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-extrabold text-[#0C1116]">
                  {currency === "INR" ? "₹299" : "$4"}
                  <span className="text-xs font-medium text-[#6B747C]">/mo</span>
                </div>
                <div className="text-[11px] text-slate-400 line-through">
                  {currency === "INR" ? "₹1,350/mo" : "$50/mo"}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
