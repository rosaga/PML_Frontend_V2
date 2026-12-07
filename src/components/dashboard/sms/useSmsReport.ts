"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import axios from "axios";
import { authHeaders } from "@/app/api/utils/headers/headers";
import { getSmsReportRange, localDateKey } from "@/lib/sms/reports";

type ReportData = { report: object; graph: unknown[] };
type Options = {
  endpoint: "sms-utilization-report" | "sms-consumer-report" | "sms-efficiency-report";
  selectedYear: string;
  selectedMonth: string;
  serviceId?: string;
};

function selectedOrganization() {
  return localStorage.getItem("selectedAccountId") || "";
}

function subscribeOrganization(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("organization-changed", callback);
  window.addEventListener("focus", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("organization-changed", callback);
    window.removeEventListener("focus", callback);
  };
}

export function useSmsOrganization() {
  return useSyncExternalStore(subscribeOrganization, selectedOrganization, () => "");
}

export function useSmsReport<T extends ReportData>({ endpoint, selectedYear, selectedMonth, serviceId }: Options) {
  const orgId = useSmsOrganization();
  const [revision, setRevision] = useState(0);
  const today = localDateKey(new Date());
  const { range, rangeError } = useMemo(() => {
    try {
      return { range: getSmsReportRange(selectedYear, selectedMonth, new Date(`${today}T12:00:00`)), rangeError: null };
    } catch (error) {
      return { range: null, rangeError: error instanceof Error ? error.message : "Invalid reporting period." };
    }
  }, [selectedYear, selectedMonth, today]);

  const base = (endpoint === "sms-efficiency-report" ? process.env.NEXT_PUBLIC_SMS_API_URL : "") ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    `${(process.env.NEXT_PUBLIC_ZOHARI_URL || "https://messaging-peak-1048592730476.europe-west4.run.app").replace(/\/$/, "")}/api/v1`;
  const params = range ? new URLSearchParams({
    [endpoint === "sms-consumer-report" ? "granularity" : "group"]: range.group,
    start_date: range.startDate,
    end_date: range.endDate,
    ...(serviceId ? { service_id: serviceId } : {}),
  }) : null;
  const url = params && orgId ? `${base.replace(/\/$/, "")}/organization/${encodeURIComponent(orgId)}/${endpoint}?${params}` : "";
  // A fresh identity also handles A → B → A filter changes without reusing an
  // earlier A response while the new A request is still pending.
  const key = useMemo(() => ({ url, revision }), [url, revision]);
  const [result, setResult] = useState<{ key: typeof key; data: T | null; error: string | null } | null>(null);

  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    const isCurrent = () => !controller.signal.aborted && selectedOrganization() === orgId;
    const load = async () => {
      try {
        const config = await authHeaders();
        if (!isCurrent()) return;
        const response = await axios.get<T>(url, { ...config, signal: controller.signal });
        if (!isCurrent()) return;
        if (!response.data?.report || typeof response.data.report !== "object" || Array.isArray(response.data.report) || !Array.isArray(response.data.graph)) {
          throw new Error("The SMS service returned an invalid report. Please retry.");
        }
        setResult({ key, data: response.data, error: null });
      } catch (error: unknown) {
        if (!isCurrent()) return;
        const failure = error as { response?: { data?: { error?: unknown } }; message?: string };
        const message = failure.response?.data?.error;
        setResult({ key, data: null, error: typeof message === "string" ? message : failure.message || "Failed to load the SMS report." });
      }
    };
    void load();
    return () => controller.abort();
  }, [url, key, orgId]);

  const error = rangeError || (!orgId ? "Select an organization to view its SMS reports." : result?.key === key ? result.error : null);
  return {
    data: result?.key === key ? result.data : null,
    error,
    loading: !error && result?.key !== key,
    range,
    refetch: useCallback(() => setRevision((value) => value + 1), []),
  };
}
