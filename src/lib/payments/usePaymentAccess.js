"use client";

import { normalizeAccess } from "@/lib/organization-permissions/normalize";
import { organizationPermissionRequest } from "@/lib/organization-permissions/request";
import { resolveAirtimeOrganization } from "@/lib/airtime/organization";
import { useOrganizationQuery } from "@/lib/airtime/useOrganizationQuery";
import { getToken } from "@/utils/auth";
import { hasRole } from "@/utils/decodeToken";

async function loadPaymentAccess(orgId) {
  // Preserve the existing platform administrator UI; APIs still authorize every request.
  if (hasRole(getToken(), "SuperAdmin")) return { permission_ids: ["finance:manage", "finance:read"] };
  const externalId = await resolveAirtimeOrganization(orgId);
  return normalizeAccess(await organizationPermissionRequest("GET", `/api/v2/organization/${encodeURIComponent(externalId)}/me/permissions`));
}

export default function usePaymentAccess() {
  const query = useOrganizationQuery(loadPaymentAccess);
  const permissions = query.data?.permission_ids || [];
  return { ...query, canManage: !query.error && permissions.includes("finance:manage"), canRead: !query.error && permissions.includes("finance:read") };
}
