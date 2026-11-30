"use client";

import { useCallback, useEffect, useState } from "react";
import { getToken } from "@/utils/auth";
import { historyParams } from "./history-api";
import { contactField, type ContactFilters, type DirectoryContact, type DirectoryPage } from "./directory";

export function directoryQuery(filters: ContactFilters, page: number, size?: number) {
  return historyParams({ ...filters, page: String(page), size: size ? String(size) : undefined });
}

export async function directoryRequest<T>(organization: string, path: string, options?: {
  method?: "GET" | "POST" | "PATCH" | "DELETE";
  body?: object | FormData;
  signal?: AbortSignal;
}): Promise<T> {
  const token = getToken();
  if (!token) throw new Error("Sign in again to access the shared directory.");
  const join = path.includes("?") ? "&" : "?";
  const url = `/api/tech-provider/directory/${path}${join}organization_id=${encodeURIComponent(organization)}`;
  const body = options?.body;
  const form = body instanceof FormData;
  const response = await fetch(url, {
    method: options?.method || "GET",
    headers: { Authorization: `Bearer ${token}`, ...(body && !form ? { "Content-Type": "application/json" } : {}) },
    body: form ? body : body ? JSON.stringify(body) : undefined,
    signal: options?.signal || AbortSignal.timeout(form ? 55000 : 22000),
    cache: "no-store",
  });
  const data = await response.json().catch(() => undefined);
  if (!response.ok) throw new Error(data?.error || `Directory request failed (HTTP ${response.status}).`);
  return data as T;
}

export function useDirectory<T>(organization: string, path: string) {
  const key = `${organization}/${path}`;
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<{ key: string; data?: T; error?: string }>({ key: "" });
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  useEffect(() => {
    if (!organization || !path) return;
    const operation = new AbortController();
    directoryRequest<T>(organization, path, { signal: AbortSignal.any([operation.signal, AbortSignal.timeout(23000)]) })
      .then((data) => { if (!operation.signal.aborted) setState({ key, data }); })
      .catch((reason) => {
        if (!operation.signal.aborted) {
          const error = reason instanceof Error ? reason.message : "Could not load the shared directory.";
          setState({ key, error });
        }
      });
    return () => operation.abort();
  }, [organization, path, key, revision]);
  return { data: state.key === key ? state.data : undefined, error: state.key === key ? state.error : undefined, refresh };
}

export function uploadDirectoryContacts(organization: string, file: File, group?: string) {
  const body = new FormData();
  body.append("contacts", file);
  return directoryRequest<void>(organization, `contacts/import${historyParams({ group_id: group })}`, { method: "POST", body });
}

function csvValue(value: string) {
  const safe = /^[\s]*[=+@-]/.test(value) || /^[\t\r\n]/.test(value) ? "'" + value : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function exportDirectoryContacts(organization: string, filters: ContactFilters) {
  const rows = [["MSISDN", "FIRST_NAME", "LAST_NAME", "EMAIL", "TAG", "STATUS"]];
  const max = 10000;
  const size = 100;
  for (let page = 1; page <= max / size; page++) {
    const response = await directoryRequest<DirectoryPage<DirectoryContact>>(organization, `contacts${directoryQuery(filters, page, size)}`);
    if (response.count > max) throw new Error("This export has more than 10,000 contacts. Narrow the filters and try again.");
    const data = response.data || [];
    for (const row of data) {
      rows.push([row.mobile_no, contactField(row, "first_name"), contactField(row, "last_name"), contactField(row, "email"), row.label || "", row.status]);
    }
    if (data.length < size || rows.length - 1 >= response.count) break;
  }
  const file = new Blob([rows.map((row) => row.map(csvValue).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const href = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = href;
  link.download = "shared-contacts.csv";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(href), 1000);
}
