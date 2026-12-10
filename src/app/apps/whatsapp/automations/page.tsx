"use client";

import React from "react";
import { DashboardLayout } from "@/components/whatsapp/dashboard/layout";
import { Header } from "@/components/whatsapp/dashboard/header";
import { AutomationsLayout } from "@/components/whatsapp/automations/automations-layout";
import { useConfig } from "@/lib/whatsapp/config-context";

export default function AutomationsPage() {
  const { organizationId, organizationExternalId } = useConfig();

  return (
    <DashboardLayout>
      <AutomationsLayout
        Header={Header}
        organizationExternalId={organizationExternalId}
        metaFlowsOrganizationId={organizationExternalId || organizationId}
      />
    </DashboardLayout>
  );
}
