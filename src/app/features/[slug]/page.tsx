import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, ArrowRight, Sparkles, ShieldCheck, MessageSquare } from "lucide-react";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import FinalCTA from "@/components/landing/FinalCTA";
import WhatsAppFloatingButton from "@/components/landing/WhatsAppFloatingButton";
import { JsonLd } from "@/components/seo/json-ld";
import {
  SEO_FEATURE_PAGES,
  getFeaturePageBySlug,
} from "@/lib/seo/config";
import { buildBreadcrumbSchema, buildFaqSchema } from "@/lib/seo/json-ld";

export function generateStaticParams() {
  return SEO_FEATURE_PAGES.map((page) => ({ slug: page.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const page = getFeaturePageBySlug(slug);
  if (!page) {
    return { title: "Feature Not Found" };
  }

  return {
    title: page.metaTitle,
    description: page.metaDescription,
    keywords: page.keywords,
    alternates: {
      canonical: `/features/${page.slug}`,
    },
    openGraph: {
      title: `${page.metaTitle} | Techmine CRM`,
      description: page.metaDescription,
      url: `/features/${page.slug}`,
      type: "website",
    },
  };
}

export default async function FeatureDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const page = getFeaturePageBySlug(slug);
  if (!page) notFound();

  const otherFeatures = SEO_FEATURE_PAGES.filter((f) => f.slug !== page.slug);
  const schemas = [
    buildBreadcrumbSchema([
      { name: "Home", path: "/" },
      { name: "Features", path: "/#features" },
      { name: page.title, path: `/features/${page.slug}` },
    ]),
    ...(page.faqs.length > 0 ? [buildFaqSchema(page.faqs)] : []),
  ];

  return (
    <div className="min-h-screen bg-white text-slate-900 font-sans selection:bg-[#25D366]/30 selection:text-slate-900">
      <JsonLd data={schemas} />
      <Navbar />

      <main className="pt-28 sm:pt-32">
        {/* Hero Banner */}
        <section className="bg-gradient-to-b from-[#eafaf1]/80 via-[#f4fbf7]/50 to-white py-14 sm:py-20 border-b border-slate-100">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <nav aria-label="Breadcrumb" className="mb-6 flex items-center justify-center gap-2 text-xs text-slate-500 font-medium">
              <Link href="/" className="hover:text-[#00A884]">Home</Link>
              <span>/</span>
              <span>Features</span>
              <span>/</span>
              <span className="text-slate-900 font-semibold">{page.title}</span>
            </nav>

            <div className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E8F8F5] text-[#00A884] text-xs font-bold border border-[#D1F2EB] mb-5">
              <Sparkles className="w-3.5 h-3.5 fill-current" />
              <span>{page.badge}</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-heading font-extrabold text-slate-900 tracking-tight leading-[1.12] mb-5">
              {page.heroHeadline}
            </h1>

            <p className="text-base sm:text-lg text-slate-600 max-w-3xl mx-auto leading-relaxed mb-8">
              {page.heroSubheadline}
            </p>

            <div className="flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-[#00A884] hover:bg-[#008f70] text-white font-semibold text-sm shadow-md shadow-[#00A884]/25 transition-all"
              >
                <span>Start Free 14-Day Trial</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/pricing"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 font-semibold text-sm transition-all"
              >
                <span>View Pricing Plans</span>
              </Link>
            </div>
          </div>
        </section>

        {/* Key Capabilities */}
        <section className="py-16 sm:py-20">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-12">
              <h2 className="text-2xl sm:text-4xl font-heading font-extrabold text-slate-900 mb-3">
                Built for Scale, Reliability &amp; Conversion
              </h2>
              <p className="text-slate-600 text-sm sm:text-base">
                Every capability engineered to help Indian and global businesses turn WhatsApp conversations into revenue.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {page.highlights.map((item, idx) => (
                <article
                  key={idx}
                  className="p-7 rounded-2xl border border-slate-200/80 bg-white shadow-xs hover:shadow-md transition-shadow"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#E8F8F5] text-[#00A884] flex items-center justify-center mb-4">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 font-heading mb-2">
                    {item.title}
                  </h3>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {item.description}
                  </p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Popular Use Cases */}
        <section className="py-16 bg-slate-50 border-y border-slate-200/70">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-2xl sm:text-3xl font-heading font-extrabold text-slate-900 mb-8 text-center">
              Top Business Use Cases
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {page.useCases.map((uc, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-3 p-5 rounded-2xl bg-white border border-slate-200/80"
                >
                  <CheckCircle2 className="w-5 h-5 text-[#00A884] shrink-0 mt-0.5" />
                  <p className="text-sm font-medium text-slate-700 leading-relaxed">{uc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Feature-Specific FAQs */}
        {page.faqs.length > 0 && (
          <section className="py-16">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
              <h2 className="text-2xl sm:text-3xl font-heading font-extrabold text-slate-900 mb-8 text-center">
                Frequently Asked Questions
              </h2>
              <div className="space-y-4">
                {page.faqs.map((faq, idx) => (
                  <div key={idx} className="p-6 rounded-2xl bg-slate-50 border border-slate-200/70">
                    <h3 className="text-base font-bold text-slate-900 mb-2">{faq.question}</h3>
                    <p className="text-sm text-slate-600 leading-relaxed">{faq.answer}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* Internal Cross-Links to Other SEO Feature Pages */}
        <section className="py-14 bg-white border-t border-slate-100">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-xl font-heading font-bold text-slate-900 mb-6 text-center">
              Explore More Techmine CRM Capabilities
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {otherFeatures.map((feat) => (
                <Link
                  key={feat.slug}
                  href={`/features/${feat.slug}`}
                  className="group p-5 rounded-2xl border border-slate-200 hover:border-[#00A884] transition-all bg-white"
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-[#00A884] mb-2">
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{feat.badge}</span>
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#00A884] transition-colors mb-1">
                    {feat.title}
                  </h3>
                  <p className="text-xs text-slate-500 line-clamp-2">{feat.metaDescription}</p>
                </Link>
              ))}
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
