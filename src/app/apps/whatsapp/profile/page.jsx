"use client";

import CompanyProfile from "@/components/profile/company-profile";
import { DashboardLayout } from "@/components/whatsapp/dashboard/layout";
import { Header } from "@/components/whatsapp/dashboard/header";
import { useConfig } from "@/lib/whatsapp/config-context";

const requestOptions = { adapter: "fetch", fetchOptions: { cache: "no-store" } };

export default function ProfilePage() {
  const { organizationId } = useConfig();
  return (
    <DashboardLayout>
      <Header title="Profile" />
      <CompanyProfile withinDashboard organizationId={organizationId} requestOptions={requestOptions} />
    </DashboardLayout>
  );
}
