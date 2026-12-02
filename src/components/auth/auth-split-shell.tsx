"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { CheckCircle2, MessageSquare, TrendingUp, ShoppingBag } from "lucide-react";
import type { User } from "firebase/auth";

const DEVICE_ID_STORAGE_KEY = "techmine_device_id";

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (existing && existing.trim()) return existing.trim();
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `dev_${Date.now()}`;
  }
}

export async function establishClientSession(
  user: User,
  extra?: { fullName?: string },
): Promise<string> {
  const idToken = await user.getIdToken();
  const deviceId = getOrCreateDeviceId();
  try {
    const res = await fetch("/api/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        idToken,
        deviceId,
        ...(extra?.fullName ? { fullName: extra.fullName } : {}),
      }),
    });
    if (res.ok) {
      const data = await res.json().catch(() => null);
      if (data?.deviceId && typeof window !== "undefined") {
        try {
          localStorage.setItem(DEVICE_ID_STORAGE_KEY, String(data.deviceId));
        } catch {}
      }
    }
  } catch (err) {
    console.warn("Session API warning:", err);
  }
  document.cookie = `__session=${idToken}; path=/; max-age=1209600; SameSite=Lax`;
  return idToken;
}

interface AuthSplitShellProps {
  topPrompt: string;
  topLinkLabel: string;
  topLinkHref: string;
  leftHeadline: string;
  children: ReactNode;
}

const TRUSTED_CAPABILITIES = [
  "Meta Cloud API",
  "QR Coexistence",
  "AI Chatbot 24/7",
  "Razorpay",
  "Shopify Sync",
  "OTP REST API",
  "Webhooks",
  "Bulk Broadcast",
];

export function AuthSplitShell({
  topPrompt,
  topLinkLabel,
  topLinkHref,
  leftHeadline,
  children,
}: AuthSplitShellProps) {
  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-[43%_57%] bg-white font-sans">
      {/* Left Brand Showcase Column (AiSensy Mint-Teal Panel with Studio Portrait) */}
      <aside className="hidden lg:flex flex-col justify-between bg-[#EAF4F2] px-10 xl:px-14 py-8 relative overflow-hidden">
        {/* Top Logo & Headline */}
        <div>
          <Link href="/" className="inline-flex items-center group" aria-label="Back to Techmine CRM Home">
            <Image
              src="/techmine-logo.png"
              alt="Techmine CRM"
              width={240}
              height={64}
              priority
              className="h-14 w-auto object-contain transition-transform group-hover:scale-[1.02]"
            />
          </Link>

          <h2 className="mt-5 text-[28px] xl:text-[31px] font-heading font-extrabold text-[#0A474C] leading-[1.18] tracking-tight max-w-md">
            {leftHeadline}
          </h2>
        </div>

        {/* Center Studio Portrait with Dashed Orbit & Floating Campaign Cards */}
        <div className="my-4 flex items-center justify-center">
          <div className="relative w-full max-w-[390px] h-[340px] flex items-center justify-center">
            {/* Dashed Orbit Circle */}
            <div className="absolute w-[300px] h-[300px] rounded-full border border-dashed border-[#0A474C]/20" />

            {/* Hero Portrait seamlessly masked into #EAF4F2 */}
            <div className="relative z-10 w-[260px] h-[300px] flex items-end justify-center overflow-hidden [mask-image:radial-gradient(ellipse_at_center,black_58%,transparent_96%)]">
              <Image
                src="/auth-hero-girl.jpg"
                alt="WhatsApp Marketing with Techmine CRM"
                fill
                sizes="280px"
                priority
                className="object-cover object-top"
              />
            </div>

            {/* Top-Left Promo Broadcast Card */}
            <div className="absolute left-3 top-2 z-20 rounded-xl bg-[#0B1F14] text-white shadow-xl p-2.5 w-[108px] border border-white/15">
              <div className="rounded-lg bg-gradient-to-br from-[#03CF65] to-[#047857] px-2 py-2 text-center mb-1.5">
                <div className="text-[9px] font-bold uppercase tracking-wider text-white/90">
                  Flash Offer
                </div>
                <div className="text-sm font-extrabold text-white leading-tight">
                  20% OFF
                </div>
              </div>
              <div className="flex items-center justify-between text-[9px] text-slate-300 font-medium px-0.5">
                <span>WhatsApp</span>
                <span className="text-[#03CF65] font-bold">98% Open</span>
              </div>
            </div>

            {/* Top-Right WhatsApp Chat Bubble */}
            <div className="absolute right-0 top-12 z-20 rounded-xl bg-white border border-emerald-200/80 shadow-lg p-2.5 w-[150px]">
              <div className="flex items-center gap-1.5 mb-1">
                <span className="h-4 w-4 rounded-full bg-[#03CF65] text-white flex items-center justify-center shrink-0">
                  <MessageSquare className="h-2.5 w-2.5 fill-current" />
                </span>
                <span className="text-[10px] font-bold text-[#0C1116]">WhatsApp Reply</span>
              </div>
              <div className="rounded-lg bg-[#E3F6E9] px-2 py-1 text-[10px] font-semibold text-[#157A39]">
                &ldquo;I want to buy this!&rdquo;
              </div>
            </div>

            {/* Bottom-Left Floating Metric: 3.2x Clicks */}
            <div className="absolute left-2 bottom-16 z-20 rounded-xl bg-white border border-slate-100 shadow-lg px-2.5 py-2 flex items-center gap-2">
              <div className="h-6 w-6 rounded-lg bg-[#E3F6E9] text-[#157A39] flex items-center justify-center">
                <TrendingUp className="h-3.5 w-3.5" />
              </div>
              <div>
                <div className="text-xs font-extrabold text-[#0C1116] leading-none">3.2x</div>
                <div className="text-[9px] text-slate-500 font-medium">Clicks</div>
              </div>
            </div>

            {/* Bottom-Left Secondary Pill: 150x ROI */}
            <div className="absolute left-9 bottom-3 z-20 rounded-xl bg-white border border-slate-100 shadow-md px-2.5 py-1.5 flex items-center gap-1.5">
              <ShoppingBag className="h-3 w-3 text-[#047857]" />
              <span className="text-[10px] font-extrabold text-[#0C1116]">150X ROI</span>
            </div>

            {/* Bottom-Right Order Placed Badge */}
            <div className="absolute right-2 bottom-14 z-20 rounded-xl bg-white border border-emerald-200 shadow-lg px-3 py-2 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#03CF65] shrink-0" />
              <span className="text-xs font-bold text-[#0C1116]">Order Placed</span>
            </div>
          </div>
        </div>

        {/* Bottom Trust Strip */}
        <div>
          <div className="flex items-center gap-3 mb-3.5">
            <div className="h-px flex-1 bg-[#0A474C]/15" />
            <span className="text-[11px] font-semibold text-[#3C5C5E] tracking-wide">
              Powering high-converting WhatsApp workflows
            </span>
            <div className="h-px flex-1 bg-[#0A474C]/15" />
          </div>

          <div className="grid grid-cols-4 gap-2 text-center">
            {TRUSTED_CAPABILITIES.map((label) => (
              <div
                key={label}
                className="rounded-lg bg-white/80 border border-[#0A474C]/10 px-2 py-1.5 text-[11px] font-bold text-[#0A474C] truncate"
              >
                {label}
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Right White Authentication Column */}
      <main className="flex flex-col min-h-screen bg-white px-6 sm:px-10 py-8">
        <div className="flex items-center justify-between">
          <Link href="/" className="lg:hidden inline-flex items-center" aria-label="Techmine CRM">
            <Image
              src="/techmine-logo.png"
              alt="Techmine CRM"
              width={200}
              height={54}
              priority
              className="h-11 w-auto object-contain"
            />
          </Link>

          <div className="ml-auto text-sm text-slate-600 font-medium">
            {topPrompt}{" "}
            <Link
              href={topLinkHref}
              className="font-semibold text-[#0A474C] hover:text-[#03CF65] transition-colors underline-offset-4 hover:underline"
            >
              {topLinkLabel}
            </Link>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center py-8">
          <div className="w-full max-w-[390px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
