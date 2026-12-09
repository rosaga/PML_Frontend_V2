"use client";

import { DashboardLayout } from "@/components/whatsapp/dashboard/layout";
import { Header } from "@/components/whatsapp/dashboard/header";
import { MetaFlowsWorkspace } from "@/components/whatsapp/meta-flows/meta-flows-workspace";
import { useConfig } from "@/lib/whatsapp/config-context";

export default function MetaFlowsPage() {
  const { organizationExternalId, organizationId, isLoading } = useConfig();
  const effectiveOrganizationId = organizationExternalId || organizationId;
  return (
    <DashboardLayout>
      <div className="min-h-screen">
        <Header
          title="Meta Flows & Catalogues"
          description="Create and manage your WhatsApp Meta Flows and catalogues"
        />
        <div className="p-6">
          <MetaFlowsWorkspace
            key={effectiveOrganizationId}
            organizationId={effectiveOrganizationId}
            organizationLoading={isLoading}
            basePath="/apps/whatsapp/meta-flows"
          />
        </div>
      </div>
    </DashboardLayout>
  );
}
