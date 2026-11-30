export type DirectoryContact = {
  id: number;
  mobile_no: string;
  first_name?: string;
  last_name?: string;
  label?: string;
  status: "ACTIVE" | "DEACTIVE";
  metadata?: Record<string, unknown> | null;
};

export type DirectoryGroup = {
  id: number;
  name: string;
  description: string;
  contact_count?: number;
  created_at: string;
};

export type DirectoryMember = {
  id: number;
  contact_id: number;
  contact?: DirectoryContact;
  created_at: string;
};

export type DirectoryPage<T> = { data: T[]; count: number };
export type SearchField = "mobile" | "first" | "last";
export type ContactFilters = { search?: string; field?: SearchField; status?: string; tag?: string };
export const directoryPageSize = 25;
export const maxContactImportSize = 5 * 1024 * 1024;

export function normalizeDirectoryPhone(value: string) {
  const trimmed = value.trim();
  if (!/^[+0-9(). \t-]+$/.test(trimmed)) return "";
  let digits = trimmed.replace(/[(). \t-]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  else if (digits.startsWith("00")) digits = digits.slice(2);
  else if (/^0[17][0-9]{8}$/.test(digits)) digits = `254${digits.slice(1)}`;
  else if (/^[17][0-9]{8}$/.test(digits)) digits = `254${digits}`;
  return /^[1-9][0-9]{6,14}$/.test(digits) ? digits : "";
}

export function contactField(contact: DirectoryContact, key: "first_name" | "last_name" | "email") {
  if (key !== "email" && contact[key]) return contact[key] || "";
  const meta = contact.metadata;
  const name = key.toUpperCase();
  const value = meta?.[name] ?? meta?.[name.replace("_", "")];
  return typeof value === "string" ? value : "";
}

export function contactName(contact: DirectoryContact) {
  return [contactField(contact, "first_name"), contactField(contact, "last_name")].filter(Boolean).join(" ");
}
