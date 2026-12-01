import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, Users, Zap, Globe, ArrowRight } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import FinalCTA from "@/components/landing/FinalCTA";
import WhatsAppFloatingButton from "@/components/landing/WhatsAppFloatingButton";
import { JsonLd } from "@/components/seo/json-ld";
import { BRAND_INFO } from "@/lib/seo/config";
import { buildBreadcrumbSchema } from "@/lib/seo/json-ld";

export const metadata: Metadata = {
  title: "About Techmine CRM — WhatsApp Business API & AI Automation Platform",
  description:
    "Learn about Techmine CRM, India's dual-engine WhatsApp Business API & Coexistence CRM platform helping businesses automate sales, support, broadcasts, and OTP messaging.",
  alternates: {
    canonical: "/about",
  },
};

export default function AboutPage() {
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "About Us", path: "/about" },
  ]);

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans">
      <JsonLd data={breadcrumb} />
      <Navbar />

      <main className="pt-28 sm:pt-32">
        <section className="bg-gradient-to-b from-[#eafaf1]/80 to-white py-16 px-4 sm:px-6 lg:px-8 border-b border-slate-100">
          <div className="max-w-4xl mx-auto text-center">
            <nav aria-label="Breadcrumb" className="mb-5 flex items-center justify-center gap-2 text-xs text-slate-500 font-medium">
              <Link href="/" className="hover:text-[#00A884]">Home</Link>
              <span>/</span>
              <span className="text-slate-900 font-semibold">About Us</span>
            </nav>
            <h1 className="text-3xl sm:text-5xl font-heading font-extrabold text-slate-900 tracking-tight mb-5">
              Empowering Businesses to Scale Faster on WhatsApp
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed">
              {BRAND_INFO.name} is built in India for ambitious startups, SMEs, e-commerce brands, and enterprises that rely on WhatsApp as their #1 customer revenue channel.
            </p>
          </div>
        </section>

        <section className="py-16 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto space-y-12">
          <div className="prose prose-slate max-w-none space-y-4 text-slate-600 leading-relaxed">
            <h2 className="text-2xl sm:text-3xl font-heading font-extrabold text-slate-900">
              Our Mission: Dual-Engine Freedom Without Vendor Lock-In
            </h2>
            <p>
              Most WhatsApp CRM platforms force businesses to choose between expensive per-conversation API markups or unreliable browser extensions. We engineered <strong>Techmine CRM</strong> to solve both: a unified workspace running the <strong>Official Meta WhatsApp Cloud API</strong> side-by-side with our zero-fee <strong>WhatsApp Coexistence QR Engine</strong>.
            </p>
            <p>
              From our headquarters in <strong>Lucknow, Uttar Pradesh, India</strong>, our engineering and support teams serve businesses nationwide and globally with enterprise-grade security, 24/7 AI Chatbot automation, multi-agent team inboxes, and reliable Developer REST APIs.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { icon: Zap, title: "Dual-Engine Architecture", desc: "Official Meta Cloud API + Zero-Fee Phone QR Coexistence in one dashboard." },
              { icon: ShieldCheck, title: "Security First", desc: "Edge WAF defense, AES-256 encrypted credentials, HMAC webhooks, and IP allowlisting." },
              { icon: Users, title: "Built for Teams", desc: "Shared live inbox, lead pipelines, and zero per-seat markup on Growth plans." },
              { icon: Globe, title: "India & Global Ready", desc: "Transparent INR pricing with Razorpay tax invoices and global E.164 messaging." },
            ].map((item, i) => {
              const Icon = item.icon;
              return (
                <div key={i} className="p-6 rounded-2xl border border-slate-200 bg-white shadow-xs">
                  <Icon className="w-6 h-6 text-[#00A884] mb-3" />
                  <h3 className="font-bold text-slate-900 text-base mb-1.5">{item.title}</h3>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{item.desc}</p>
                </div>
              );
            })}
          </div>

          <div className="p-8 rounded-3xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div>
              <h2 className="text-xl font-heading font-bold text-slate-900 mb-1">
                Ready to see Techmine CRM in action?
              </h2>
              <p className="text-sm text-slate-600">
                Talk to our onboarding specialists at {BRAND_INFO.phoneDisplay} or start your free trial right now.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <Link
                href="/contact"
                className="px-5 py-2.5 rounded-full bg-white border border-slate-300 text-slate-800 font-semibold text-sm hover:border-[#00A884]"
              >
                Contact Us
              </Link>
              <Link
                href="/signup"
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#00A884] hover:bg-[#008f70] text-white font-semibold text-sm"
              >
                <span>Start Free</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>
        </section>

        <FinalCTA />
      </main>

      <Footer />
      <WhatsAppFloatingButton phoneNumber="9511450914" />
    </div>
  );
}
