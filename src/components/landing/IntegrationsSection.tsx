"use client";

import Link from "next/link";
import { ArrowRight, PlugZap } from "lucide-react";
import { IntegrationsGrid } from "@/components/integrations/integrations-grid";

export default function IntegrationsSection() {
  return (
    <section
      id="integrations"
      className="py-20 bg-[#F4F9F5]/65 border-y border-[#E2EFE7]/70 relative overflow-hidden"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E3F6E9] border border-[#03CF65]/25 text-[#157A39] text-xs font-bold mb-4">
              <PlugZap className="w-3.5 h-3.5 text-[#03CF65]" />
              <span>Integrations &amp; Developer APIs</span>
            </div>

            <h2 className="text-3xl sm:text-4xl font-heading font-extrabold text-[#0C1116] leading-[1.15] tracking-tight mb-3">
              Connect Your Store, CRM &amp; Apps with{" "}
              <span className="text-[#03CF65]">WhatsApp</span>
            </h2>
            <p className="text-sm sm:text-base text-[#5A6B65] leading-relaxed">
              Send automated order updates, OTPs, and lead follow-ups directly via our live REST API &amp; Webhooks — with native 1-click connectors for Shopify, WooCommerce, and Zoho CRM arriving soon.
            </p>
          </div>

          <Link
            href="/integrations"
            className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-[#0B1F14] hover:bg-[#133522] text-white text-xs sm:text-sm font-bold transition-colors shrink-0 self-start md:self-auto"
          >
            <span>Explore All Integrations</span>
            <ArrowRight className="w-4 h-4 text-[#03CF65]" />
          </Link>
        </div>

        {/* 6 Featured Cards (Live REST API, Shopify, WooCommerce, Zoho CRM, Razorpay, Pabbly) */}
        <IntegrationsGrid mode="public" limit={6} />
      </div>
    </section>
  );
}
