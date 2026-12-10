import { getToken } from "./auth";

export async function fetchWhatsAppContact(organizationId: string, mobileNo: string, signal?: AbortSignal) {
  const token = getToken();
  const params = new URLSearchParams({ organizationId, mobileNo });
  const response = await fetch(`/api/whatsapp/contacts?${params}`, {
    headers: { "x-auth-token": token },
    cache: "no-store",
    signal,
  });
  const contact = response.ok ? await response.json() : null;
  return { status: response.status, contact };
}

export function getContactDisplayName(contact: {
  first_name?: string;
  last_name?: string;
  metadata?: { FIRSTNAME?: string; LASTNAME?: string };
} | null) {
  if (!contact) return "";
  return [contact.first_name, contact.last_name].filter(Boolean).join(" ") ||
    [contact.metadata?.FIRSTNAME, contact.metadata?.LASTNAME].filter(Boolean).join(" ");
}
