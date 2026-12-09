"use client";

import { GetAirtimeAccess } from "@/app/api/actions/airtimeReward/airtimeBulk";
import { useOrganizationQuery } from "./useOrganizationQuery";

export function useAirtimeAccess() {
  const query = useOrganizationQuery(GetAirtimeAccess);
  return {
    ...query,
    canRead: !query.error && query.data?.permission_ids.includes("airtime_rewards:read") === true,
    canSend: !query.error && query.data?.permission_ids.includes("airtime_rewards:send") === true,
  };
}
