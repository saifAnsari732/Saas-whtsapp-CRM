import type { Metadata } from "next";
import Link from "next/link";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import { JsonLd } from "@/components/seo/json-ld";
import { BRAND_INFO } from "@/lib/seo/config";
import { buildBreadcrumbSchema } from "@/lib/seo/json-ld";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "Terms of Service governing subscription plans, WhatsApp Business API acceptable use, developer API access, and billing on Techmine CRM.",
  alternates: {
    canonical: "/terms",
  },
};

export default function TermsOfServicePage() {
  const breadcrumb = buildBreadcrumbSchema([
    { name: "Home", path: "/" },
    { name: "Terms of Service", path: "/terms" },
  ]);

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans">
      <JsonLd data={breadcrumb} />
      <Navbar />

      <main className="pt-28 sm:pt-32 pb-20 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
        <nav aria-label="Breadcrumb" className="mb-6 flex items-center gap-2 text-xs text-slate-500 font-medium">
          <Link href="/" className="hover:text-[#00A884]">Home</Link>
          <span>/</span>
          <span className="text-slate-900 font-semibold">Terms of Service</span>
        </nav>

        <h1 className="text-3xl sm:text-4xl font-heading font-extrabold text-slate-900 mb-3">
          Terms of Service
        </h1>
        <p className="text-sm text-slate-500 mb-10">
          Effective Date: January 1, 2026 • {BRAND_INFO.name} (www.techmine.online)
        </p>

        <div className="space-y-8 text-sm sm:text-base text-slate-700 leading-relaxed">
          <section>
            <h2 className="text-xl font-bold text-slate-900 mb-2">1. Acceptance of Terms</h2>
            <p>
              By accessing or using {BRAND_INFO.name} (www.techmine.online), you agree to comply with these Terms of Service and Meta&apos;s WhatsApp Business Messaging Policies.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-slate-900 mb-2">2. Acceptable WhatsApp Messaging Use</h2>
            <p>
              Users must obtain valid customer opt-in before sending promotional broadcasts or automated follow-ups. Unsolicited spam, fraudulent impersonation, illegal content, or automated abuse of our API gateway will result in immediate account suspension.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-slate-900 mb-2">3. Subscriptions, Billing &amp; Expiration</h2>
            <p>
              Subscription plans are billed for your selected duration (1, 3, 6, or 12 months) via Razorpay with instant activation and downloadable tax invoices. Plan features remain active through the exact expiration timestamp displayed in your Billing dashboard. Official Meta Cloud API conversation charges are billed separately by Meta.
            </p>
          </section>

          <section>
            <h2 className="text-xl font-bold text-slate-900 mb-2">4. Contact &amp; Support</h2>
            <p>
              For billing inquiries, technical support, or legal notices, contact us at{" "}
              <a href={`mailto:${BRAND_INFO.email}`} className="text-[#00A884] font-semibold hover:underline">
                {BRAND_INFO.email}
              </a>{" "}
              or {BRAND_INFO.phoneDisplay}.
            </p>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
