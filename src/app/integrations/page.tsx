import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, PlugZap, Sparkles } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import FinalCTA from "@/components/landing/FinalCTA";
import WhatsAppFloatingButton from "@/components/landing/WhatsAppFloatingButton";
import { IntegrationsGrid } from "@/components/integrations/integrations-grid";
import { JsonLd } from "@/components/seo/json-ld";
import { buildBreadcrumbSchema } from "@/lib/seo/json-ld";

export const metadata: Metadata = {
  title: "Integrations — Shopify, WooCommerce, Zoho CRM & WhatsApp REST API",
  description:
    "Connect Shopify, WooCommerce, Zoho CRM, Razorpay, Pabbly Connect, Zapier, and any custom backend via Techmine CRM Developer REST API & Webhooks.",
  alternates: {
    canonical: "/integrations",
  },
};

export default function PublicIntegrationsPage() {
  const schemas = [
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Integrations", path: "/integrations" },
    ]),
  ];

  return (
    <div className="min-h-screen bg-white text-[#0C1116] font-sans selection:bg-[#03CF65]/25">
      <JsonLd data={schemas} />
      <Navbar />

      <main className="pt-24 sm:pt-28">
        {/* Hero Header */}
        <section className="bg-[linear-gradient(180deg,_#EAF4F2_0%,_#F4F9F5_55%,_#ffffff_100%)] pt-12 pb-12 px-4 sm:px-6 lg:px-8 border-b border-[#E2EFE7]/60">
          <div className="max-w-4xl mx-auto text-center">
            <nav
              aria-label="Breadcrumb"
              className="mb-4 flex items-center justify-center gap-2 text-xs text-[#5A6B65] font-medium"
            >
              <Link href="/" className="hover:text-[#03CF65]">
                Home
              </Link>
              <span>/</span>
              <span className="text-[#0C1116] font-semibold">Integrations</span>
            </nav>

            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E3F6E9] border border-[#03CF65]/25 text-[#157A39] text-xs font-bold mb-4">
              <Sparkles className="w-3.5 h-3.5 text-[#03CF65]" />
              <span>Automated Notifications on WhatsApp</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-heading font-extrabold text-[#0C1116] leading-[1.15] tracking-tight mb-4">
              Techmine CRM{" "}
              <span className="text-[#03CF65]">Integrations</span> &amp; APIs
            </h1>
            <p className="text-[#5A6B65] text-sm sm:text-base max-w-2xl mx-auto leading-relaxed mb-7">
              Automate order confirmations, abandoned cart reminders, OTP verification, and CRM sync across your favorite E-commerce stores, Payment gateways &amp; CRMs.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3.5">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#03CF65] hover:bg-[#02B659] text-white font-bold text-sm transition-all shadow-sm"
              >
                <span>Start for FREE</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/docs"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-white hover:bg-[#F4F9F5] text-[#0C1116] border border-[#E2E8F0] font-bold text-sm transition-colors"
              >
                <PlugZap className="w-4 h-4 text-[#03CF65]" />
                <span>Explore Live REST API</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Filterable Integrations Grid */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <IntegrationsGrid mode="public" />
        </section>

        <FinalCTA />
      </main>

      <Footer />
      <WhatsAppFloatingButton phoneNumber="9511450914" />
    </div>
  );
}
