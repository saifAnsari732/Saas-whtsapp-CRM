import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import { JsonLd } from "@/components/seo/json-ld";
import { BRAND_INFO } from "@/lib/seo/config";
import { buildBreadcrumbSchema } from "@/lib/seo/json-ld";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description:
    "Read the Techmine CRM Privacy Policy explaining how we collect, encrypt, protect, and process WhatsApp Business API and CRM workspace data.",
  alternates: {
    canonical: "/privacy",
  },
};

export default function PrivacyPolicyPage() {
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Privacy Policy", path: "/privacy" },
  ]);

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans">
      <JsonLd data={breadcrumb} />
      <Navbar />

      <main className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-slate-500 font-medium">
          <Link href="/" className="hover:text-[#00A884]">Home</Link>
          <span>/</span>
          <span className="text-slate-900 font-semibold">Privacy Policy</span>
        </nav>

        <h1 className="text-3xl sm:text-4xl font-heading font-extrabold text-slate-900 mb-3">
          Privacy Policy
        </h1>
        <p className="text-sm text-slate-500 mb-10">
          Effective Date: January 1, 2026 • {BRAND_INFO.name} (www.techmine.online)
        </p>

        <div className="space-y-8 text-sm sm:text-base text-slate-700 leading-relaxed">
          <section>
            <h2 className="text-xl font-bold text-slate-900 mb-2">1. Information We Collect</h2>
            <p>
              When you register for {BRAND_INFO.name}, we collect your business contact information (name, email address, phone number), workspace settings, Meta WhatsApp Business API configuration credentials, and customer communication records strictly necessary to provide CRM, chatbot, and messaging services.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-slate-900 mb-2">2. How We Use Your Data</h2>
            <p>
              We use workspace data solely to deliver WhatsApp messages, run your configured AI chatbots and follow-up sequences, synchronize shared team inboxes, process Razorpay billing invoices, and prevent security abuse. We never sell or rent customer phone lists or conversation logs to third parties.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-slate-900 mb-2">3. Security &amp; Encryption</h2>
            <p>
              All traffic is protected via HTTPS/TLS with HSTS. WhatsApp access tokens and webhook secrets are encrypted at rest using AES-256-GCM, Developer API keys are stored only as cryptographic SHA-256 hashes, and every API endpoint is guarded by tenant isolation and Edge WAF protections.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-slate-900 mb-2">4. Data Retention &amp; Deletion</h2>
            <p>
              Workspace administrators can disconnect WhatsApp channels, delete contacts, or request complete account and data deletion at any time by emailing{" "}
              <a href={`mailto:${BRAND_INFO.email}`} className="text-[#00A884] font-semibold hover:underline">
                {BRAND_INFO.email}
              </a>{" "}
              or calling {BRAND_INFO.phoneDisplay}. Deletion requests are fulfilled within 7 business days.
            </p>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
