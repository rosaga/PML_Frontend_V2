import { messageListErrorMessage } from "./message-list-errors";

export class MessageListError extends Error {
  constructor(message: string, public status: number) {
    super(message);
    this.name = "MessageListError";
  }
}

const ENDPOINT = "/api/whatsapp/whatsapp-internal/messages/list";

/**
 * The organization's WhatsApp external ID, saved by config-context after the
 * account is verified (key "whatsapp-external-id-<org id>").
 */
function externalIdFor(orgId: string): string {
  if (typeof window === "undefined" || !orgId) return "";
  try {
    return (localStorage.getItem(`whatsapp-external-id-${orgId}`) || "").trim();
  } catch {
    return "";
  }
}

async function fetchOne(url: string, options: RequestInit, headers: Headers): Promise<Response> {
  const response = await fetch(url, { ...options, headers, cache: "no-store" });
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new MessageListError(messageListErrorMessage(response.status, data), response.status);
  }
  return response;
}

const timeOf = (message: any) => new Date(message?.created_at || message?.updated_at || 0).getTime();

/**
 * Merges two message-list answers: messages without duplicates, in the
 * requested order, cut to the requested page size; counts added together.
 */
function mergeLists(url: string, first: any, second: any): any {
  const params = new URL(url, "http://local").searchParams;
  const size = Number(params.get("size")) || 0;
  const ascending = !/desc/i.test(params.get("orderby") || "created_at DESC");

  const seen = new Set<string>();
  const merged: any[] = [];
  [first?.data, second?.data].forEach((list) => {
    if (!Array.isArray(list)) return;
    list.forEach((message: any) => {
      const key = String(message?.id ?? JSON.stringify(message));
      if (seen.has(key)) return;
      seen.add(key);
      merged.push(message);
    });
  });
  merged.sort((a, b) => (ascending ? timeOf(a) - timeOf(b) : timeOf(b) - timeOf(a)));

  const result: any = { ...(first ?? {}), data: size > 0 ? merged.slice(0, size) : merged };
  ["count", "total"].forEach((field) => {
    const a = Number(first?.[field]);
    const b = Number(second?.[field]);
    if (Number.isFinite(a) || Number.isFinite(b)) result[field] = (Number.isFinite(a) ? a : 0) + (Number.isFinite(b) ? b : 0);
  });
  return result;
}

// Reuse the existing login token as-is, without changing storage or session handling.
export async function fetchMessageList(url: string, options: RequestInit = {}): Promise<Response> {
  if (url !== ENDPOINT && !url.startsWith(`${ENDPOINT}?`)) throw new Error("Invalid WhatsApp message-list endpoint.");
  const headers = new Headers(options.headers);
  if (!headers.get("x-organization-id") && !headers.get("x-organization-external-id")) {
    throw new MessageListError("Select an organization to view WhatsApp messages.", 400);
  }
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  if (!token) throw new MessageListError(messageListErrorMessage(401), 401);
  headers.set("x-auth-token", token);

  // Messages are saved under two IDs: the organization ID and the WhatsApp
  // external ID (replies sent from the inbox and the mobile app use the external
  // ID). Load both and merge, so the organization's own messages are not missing.
  const orgId = (headers.get("x-organization-id") || "").trim();
  const externalId = (headers.get("x-organization-external-id") || externalIdFor(orgId)).trim();
  if (!orgId || !externalId || orgId === externalId) {
    return fetchOne(url, options, headers);
  }

  const byOrgId = new Headers(headers);
  byOrgId.delete("x-organization-external-id");
  const byExternalId = new Headers(headers);
  byExternalId.delete("x-organization-id");
  byExternalId.set("x-organization-external-id", externalId);

  const [first, second] = await Promise.allSettled([
    fetchOne(url, options, byOrgId).then((response) => response.json()),
    fetchOne(url, options, byExternalId).then((response) => response.json()),
  ]);
  if (first.status === "rejected" && second.status === "rejected") throw first.reason;
  const merged = mergeLists(
    url,
    first.status === "fulfilled" ? first.value : null,
    second.status === "fulfilled" ? second.value : null,
  );
  return new Response(JSON.stringify(merged), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}