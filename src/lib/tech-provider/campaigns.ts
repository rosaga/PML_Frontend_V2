import type { MessagePayload } from "./message-draft";

export type Audience = { numbers: string } | { csv: string } | { group_id: number };
export type CampaignGroup = { id: number; name: string };
export type AudiencePreview = {
  hash: string;
  source: "numbers" | "csv" | "group";
  group?: CampaignGroup;
  input_count: number;
  eligible_count: number;
  duplicate_count: number;
  inactive_count: number;
  invalid_rows: number[];
  suppressed_count: number;
  sample_recipients: string[];
};
export type Campaign = {
  id: string;
  name: string;
  source: AudiencePreview["source"];
  group_name?: string;
  template_name: string;
  template_language: string;
  template_category: string;
  consent_reference?: string;
  created_at: string;
  scheduled_at: string;
  batch_size: number;
  status: string;
  total: number;
  counts: Record<string, number>;
};
export type CampaignRecipient = {
  phone: string;
  position: number;
  scheduled_at: string;
  status: string;
  error_code?: string;
  error_description?: string;
};
export type CampaignPage<T> = { data: T[]; next_offset?: number };
export type CampaignSubmission = {
  submission_id: string;
  name: string;
  audience: Audience;
  preview_hash: string;
  template: NonNullable<MessagePayload["template"]>;
  consent_reference: string;
  scheduled_at?: string;
  batch_size?: number;
};

export const campaignTime = (value: string) =>
  new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi" }).format(new Date(value)) + " EAT";

export const audienceLabels = { numbers: "Pasted numbers", csv: "CSV upload", group: "Shared group" };

export async function campaignSubmissionId(connectionId: string, data: Omit<CampaignSubmission, "submission_id">) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const sum = await crypto.subtle.digest("SHA-256", bytes);
  const hash = Array.from(new Uint8Array(sum), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const key = `tech-provider-campaign:${connectionId}:${hash}`;
  const previous = sessionStorage.getItem(key);
  const id = previous || crypto.randomUUID();
  sessionStorage.setItem(key, id);
  return { id, key };
}
