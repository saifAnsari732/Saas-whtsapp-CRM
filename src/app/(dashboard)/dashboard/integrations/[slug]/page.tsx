import { notFound } from "next/navigation";
import { IntegrationComingSoon } from "@/components/integrations/integration-coming-soon";
import { getIntegrationBySlug } from "@/lib/integrations/catalog";

export default async function DashboardIntegrationDetailPage({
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
    <div className="py-2">
      <IntegrationComingSoon
        integration={integration}
        backHref="/dashboard/integrations"
        apiHref="/developer"
        backLabel="Back to Integrations Hub"
      />
    </div>
  );
}
