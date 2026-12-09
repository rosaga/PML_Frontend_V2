import { getToken } from "@/utils/auth";
import { TECH_PROVIDER_API_BASE_URL } from "./config";

export interface HistoryMessage {
  id: string;
  provider_id?: string;
  peer_id: string;
  profile_name?: string;
  direction: "inbound" | "outbound";
  kind: string;
  content?: string;
  template_name?: string;
  campaign_id?: string;
  has_attachment?: boolean;
  attachment_name?: string;
  attachment_url?: string;
  status: string;
  error_code?: string;
  error_description?: string;
  occurred_at: string;
  created_at: string;
  accepted_at?: string;
  sent_at?: string;
  delivered_at?: string;
  read_at?: string;
  failed_at?: string;
}

export interface Conversation {
  peer_id: string;
  profile_name?: string;
  latest_content?: string;
  latest_kind: string;
  latest_at: string;
  last_inbound_at?: string;
  unread_count: number;
}

export type MessagePage = { data: HistoryMessage[]; next_cursor?: string; conversation?: Conversation };
export type InboxPage = { data: Conversation[]; next_offset?: number };

export function historyParams(values: Record<string, string | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, value);
  const encoded = params.toString();
  return encoded ? `?${encoded}` : "";
}

function accessToken() {
  const token = getToken();
  if (!token) throw new Error("Sign in again to view WhatsApp history.");
  return token;
}

export class HistoryAPIError extends Error {
  constructor(message: string, public status: number, public code: string) {
    super(message);
  }
}

async function historyRequest(connectionId: string, path: string, signal: AbortSignal, body?: object) {
  const token = accessToken();
  const url = `${TECH_PROVIDER_API_BASE_URL}/api/v2/meta/connections/${encodeURIComponent(connectionId)}${path}`;
  const response = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body && { "Content-Type": "application/json" }),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal,
    cache: "no-store",
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    throw new HistoryAPIError(error?.error?.message || `WhatsApp request failed (status ${response.status}).`, response.status, error?.error?.code || "");
  }
  return response;
}

export async function getHistory<T>(connectionId: string, path: string, signal: AbortSignal): Promise<T> {
  return (await historyRequest(connectionId, path, signal)).json();
}

export async function postHistory<T>(connectionId: string, path: string, body: object, signal: AbortSignal): Promise<T> {
  const response = await historyRequest(connectionId, path, signal, body);
  return response.status === 204 ? undefined as T : response.json();
}

export async function markInboxRead(connectionId: string, peer: string, ids: string[], signal: AbortSignal) {
  await historyRequest(connectionId, `/conversations/${encodeURIComponent(peer)}/read`, signal, { message_ids: ids });
}

export async function getContactNames(organizationId: string, peers: string[], signal: AbortSignal): Promise<Record<string, string>> {
  const numbers = peers.filter((number) => /^[1-9][0-9]{6,14}$/.test(number));
  if (!numbers.length) return {};
  return lookupContacts(organizationId, { numbers: numbers.join(",") }, signal);
}

export function searchContactNames(organizationId: string, search: string, signal: AbortSignal) {
  return lookupContacts(organizationId, { search }, signal);
}

async function lookupContacts(organizationId: string, criteria: Record<string, string>, signal: AbortSignal): Promise<Record<string, string>> {
  const params = historyParams({ organization_id: organizationId, ...criteria });
  const response = await fetch(`/api/tech-provider/contact-names${params}`, {
    signal, cache: "no-store", headers: { Authorization: `Bearer ${accessToken()}` },
  });
  return response.ok ? response.json() : {};
}

export async function downloadHistory(connectionId: string, path: string, filename: string, signal: AbortSignal) {
  const response = await historyRequest(connectionId, path, signal);
  const objectUrl = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}

export function formatHistoryTime(value: string) {
  return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

export function messageText(message: HistoryMessage) {
  return message.content || message.template_name || message.attachment_name
    || (message.kind === "unknown" ? "Message content unavailable" : message.kind);
}
