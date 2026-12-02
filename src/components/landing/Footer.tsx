import Link from "next/link";
import Image from "next/image";
import { ShieldCheck, Lock, Zap, PhoneCall, MessageSquare } from "lucide-react";

export default function Footer() {
  return (
    <footer className="bg-[#0B1F14] text-slate-300 border-t border-white/10 pt-16 pb-10 relative overflow-hidden">
      {/* Subtle bottom emerald glow */}
      <div className="absolute -bottom-32 left-1/2 -translate-x-1/2 w-[800px] h-[260px] bg-[#03CF65]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-8 lg:gap-10 pb-12 border-b border-white/10">
          {/* Brand Column */}
          <div className="col-span-2">
            <Link
              href="/"
              className="inline-flex items-center gap-2 mb-4 bg-white rounded-xl px-3 py-2 shadow-sm"
              aria-label="Techmine CRM"
            >
              <Image
                src="/techmine-logo.png"
                alt="Techmine CRM — Official WhatsApp Business API Platform"
                width={220}
                height={58}
                className="h-10 sm:h-11 w-auto object-contain"
              />
            </Link>

            <p className="text-slate-400 text-sm mb-5 max-w-sm leading-relaxed">
              Official Meta WhatsApp Business API, Zero-Fee QR Coexistence, 24/7 AI Chatbots, Bulk Broadcasts &amp; OTP Developer REST API for high-growth teams.
            </p>

            {/* Trust Badges */}
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-semibold text-emerald-200">
                <ShieldCheck className="w-3.5 h-3.5 text-[#03CF65]" />
                Official Meta Cloud API
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-semibold text-emerald-200">
                <Lock className="w-3.5 h-3.5 text-[#03CF65]" />
                SHA-256 Encrypted
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <PhoneCall className="w-3.5 h-3.5 text-[#03CF65]" />
                +91 9511450914
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#03CF65]" />
                Lucknow, India
              </span>
            </div>
          </div>

          {/* Solutions */}
          <div>
            <h4 className="font-bold text-white text-xs uppercase tracking-wider mb-4">
              Solutions
            </h4>
            <ul className="space-y-2.5">
              <li>
                <Link
                  href="/features/whatsapp-business-api"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  WhatsApp Business API
                </Link>
              </li>
              <li>
                <Link
                  href="/features/whatsapp-ai-chatbot"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  AI Chatbot &amp; Follow-ups
                </Link>
              </li>
              <li>
                <Link
                  href="/features/whatsapp-bulk-broadcast"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  Bulk Broadcasts
                </Link>
              </li>
              <li>
                <Link
                  href="/features/whatsapp-coexistence"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  QR Coexistence
                </Link>
              </li>
              <li>
                <Link
                  href="/features/whatsapp-otp-api"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  WhatsApp OTP API
                </Link>
              </li>
            </ul>
          </div>

          {/* Platform */}
          <div>
            <h4 className="font-bold text-white text-xs uppercase tracking-wider mb-4">
              Platform
            </h4>
            <ul className="space-y-2.5">
              <li>
                <Link
                  href="/features/shared-team-inbox"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  Shared Team Inbox
                </Link>
              </li>
              <li>
                <Link
                  href="/features/no-code-flow-builder"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  Flow Builder
                </Link>
              </li>
              <li>
                <Link
                  href="/integrations"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  Integrations
                </Link>
              </li>
              <li>
                <Link
                  href="/pricing"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  Pricing &amp; Power-Ups
                </Link>
              </li>
              <li>
                <Link
                  href="/docs"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  REST API &amp; Webhooks
                </Link>
              </li>
            </ul>
          </div>

          {/* Company */}
          <div>
            <h4 className="font-bold text-white text-xs uppercase tracking-wider mb-4">
              Company
            </h4>
            <ul className="space-y-2.5">
              <li>
                <Link
                  href="/about"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  About Techmine CRM
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  Contact Sales
                </Link>
              </li>
              <li>
                <Link
                  href="/signup"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm inline-flex items-center gap-1"
                >
                  <span>Start Free Trial</span>
                  <Zap className="w-3 h-3 text-[#03CF65]" />
                </Link>
              </li>
              <li>
                <Link
                  href="/login"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  Client Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <h4 className="font-bold text-white text-xs uppercase tracking-wider mb-4">
              Support &amp; Legal
            </h4>
            <ul className="space-y-2.5">
              <li>
                <Link
                  href="/#faq"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  FAQs &amp; Help
                </Link>
              </li>
              <li>
                <Link
                  href="/privacy"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link
                  href="/terms"
                  className="text-slate-400 hover:text-[#03CF65] transition-colors text-sm"
                >
                  Terms of Service
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="pt-7 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex flex-wrap items-center gap-3">
            <span>© {new Date().getFullYear()} Techmine CRM. All rights reserved.</span>
            <span className="hidden sm:inline text-slate-600">•</span>
            <span>Made with ♥ in India</span>
          </div>

          <div className="flex items-center gap-5">
            <Link href="/privacy" className="hover:text-[#03CF65] transition-colors">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-[#03CF65] transition-colors">
              Terms
            </Link>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/[0.05] border border-white/10 text-emerald-200 font-medium">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#03CF65] opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#03CF65]" />
              </span>
              <span>All systems operational</span>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
