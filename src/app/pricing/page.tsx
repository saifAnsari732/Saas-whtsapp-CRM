import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/landing/Navbar";
import PricingSection from "@/components/landing/PricingSection";
import FAQSection from "@/components/landing/FAQSection";
import FinalCTA from "@/components/landing/FinalCTA";
import Footer from "@/components/landing/Footer";
import WhatsAppFloatingButton from "@/components/landing/WhatsAppFloatingButton";
import { JsonLd } from "@/components/seo/json-ld";
import { LANDING_FAQS } from "@/lib/seo/config";
import {
  buildBreadcrumbSchema,
  buildFaqSchema,
  buildSoftwareApplicationSchema,
} from "@/lib/seo/json-ld";

export const metadata: Metadata = {
  title: "Pricing Plans — WhatsApp Business API & Coexistence CRM (From ₹499/mo)",
  description:
    "Transparent WhatsApp CRM pricing starting at ₹499/mo. Save 5% on 3-month, 10% on 6-month, and 15% on yearly plans. Official Meta Cloud API, QR Coexistence & AI Chatbots.",
  alternates: {
    canonical: "/pricing",
  },
  openGraph: {
    title: "Techmine CRM Pricing — WhatsApp API & Coexistence Plans from ₹499/mo",
    description:
      "Affordable WhatsApp Business API & AI Chatbot plans with multi-duration discounts (5% to 15% OFF) and zero hidden Meta markup.",
    url: "/pricing",
  },
};

export default function PricingPage() {
  const schemas = [
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Pricing", path: "/pricing" },
    ]),
    buildSoftwareApplicationSchema(),
    buildFaqSchema(LANDING_FAQS),
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans selection:bg-[#25D366]/30 selection:text-slate-900">
      <JsonLd data={schemas} />
      <Navbar />

      <main className="pt-24 sm:pt-28">
        <div className="bg-gradient-to-b from-[#eafaf1]/70 to-white pt-12 pb-2 px-4 sm:px-6 lg:px-8 text-center">
          <nav aria-label="Breadcrumb" className="mb-4 flex items-center justify-center gap-2 text-xs text-slate-500 font-medium">
            <Link href="/" className="hover:text-[#00A884]">Home</Link>
            <span>/</span>
            <span className="text-slate-900 font-semibold">Pricing</span>
          </nav>
          <h1 className="text-3xl sm:text-5xl font-heading font-extrabold text-slate-900 tracking-tight mb-4">
            WhatsApp Business API &amp; CRM Pricing Plans
          </h1>
          <p className="text-slate-600 text-sm sm:text-base max-w-2xl mx-auto">
            Flexible subscriptions with instant Razorpay activation, GST-ready Tax Invoices, and automatic multi-month savings: <strong>5% OFF (3 Months)</strong>, <strong>10% OFF (6 Months)</strong>, and <strong>15% OFF (12 Months)</strong>.
          </p>
        </div>

        <PricingSection />
        <FAQSection />
        <FinalCTA />
      </main>

      <Footer />
      <WhatsAppFloatingButton phoneNumber="9511450914" />
    </div>
  );
}
