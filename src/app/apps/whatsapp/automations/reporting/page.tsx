"use client";

import React from "react";
import { DashboardLayout } from "@/components/whatsapp/dashboard/layout";
import { Header } from "@/components/whatsapp/dashboard/header";
import { ReportingLayout } from "@/components/whatsapp/automations/reporting-layout";
import { useConfig } from "@/lib/whatsapp/config-context";

export default function ReportingPage() {
  const { organizationExternalId } = useConfig();

  return (
    <DashboardLayout>
      <ReportingLayout Header={Header} organizationExternalId={organizationExternalId} />
    </DashboardLayout>
  );
}
