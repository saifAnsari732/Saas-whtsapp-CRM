import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Navbar from "@/components/landing/Navbar";
import Footer from "@/components/landing/Footer";
import WhatsAppFloatingButton from "@/components/landing/WhatsAppFloatingButton";
import { IntegrationComingSoon } from "@/components/integrations/integration-coming-soon";
import {
  INTEGRATIONS_CATALOG,
  getIntegrationBySlug,
} from "@/lib/integrations/catalog";

export async function generateStaticParams() {
  return INTEGRATIONS_CATALOG.map((item) => ({ slug: item.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const integration = getIntegrationBySlug(slug);
  if (!integration) {
    return { title: "Integration | Techmine CRM" };
  }
  return {
    title: `${integration.name} Integration — Coming Soon | Techmine CRM`,
    description: integration.shortDesc,
  };
}

export default async function PublicIntegrationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const integration = getIntegrationBySlug(slug);
  if (!integration) {
    notFound();
  }

  return (
    <div className="min-h-screen bg-[#F4F9F5]/40 text-[#0C1116] font-sans flex flex-col">
      <Navbar />
      <main className="flex-1 pt-28 pb-20 px-4 sm:px-6 lg:px-8">
        <IntegrationComingSoon
          integration={integration}
          backHref="/integrations"
          apiHref="/docs"
          backLabel="Back to Integrations"
        />
      </main>
      <Footer />
      <WhatsAppFloatingButton phoneNumber="9511450914" />
    </div>
  );
}
