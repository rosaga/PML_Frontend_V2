import axios from "axios";
import apiUrl from "@/app/api/utils/apiUtils/apiUrl";
import { authHeaders } from "@/app/api/utils/headers/headers";
import { organizationPermissionRequest } from "@/lib/organization-permissions/request";
import { normalizeAccess } from "@/lib/organization-permissions/normalize";
import { getActiveOrganizationId, refreshOrganization, resolveAirtimeOrganization } from "@/lib/airtime/organization";
import { airtimeCampaignPayload, optionalSmsFields } from "@/lib/airtime/campaign";
import { parseAirtimeCsv, previewAirtimeCsv } from "@/lib/airtime/csv";
import { apiErrorMessage } from "@/lib/airtime/result";

function requireCurrentOrganization(orgId) {
  if (!orgId || getActiveOrganizationId() !== orgId) throw new Error("The active organization changed. Review the selected account.");
}

export async function GetAirtimeAccess(orgId) {
  const externalId = await resolveAirtimeOrganization(orgId);
  requireCurrentOrganization(orgId);
  return normalizeAccess(await organizationPermissionRequest("GET", `/api/v2/organization/${encodeURIComponent(externalId)}/me/permissions`));
}

async function sendConfig(orgId) {
  requireCurrentOrganization(orgId);
  const access = await GetAirtimeAccess(orgId);
  if (!access.permission_ids.includes("airtime_rewards:send")) throw new Error("You need airtime_rewards:send permission to send airtime.");
  const externalId = await resolveAirtimeOrganization(orgId);
  const config = await authHeaders();
  if (!config?.headers?.Authorization || /^Bearer (null|undefined)$/.test(config.headers.Authorization)) throw new Error("Your session is no longer authorized. Please sign in again.");
  requireCurrentOrganization(orgId);
  return { url: `${apiUrl.GET_AIRTIME}/${encodeURIComponent(externalId)}`, config };
}

function backgroundError(error, kind) {
  const status = error?.response?.status ?? error?.status;
  const isCampaign = kind === "campaign";
  const review = isCampaign ? "Review saved campaigns and airtime history before submitting again." : "Review airtime history before submitting again.";
  const fallback = status === 400 ? (isCampaign ? "Campaign details are invalid, or the current airtime balance is insufficient. Check the group, schedule, amount and balance." : "The CSV is invalid, or the current airtime balance is insufficient. Check the file, amounts and balance.")
    : status === 404 ? (isCampaign ? "The selected contact group is unavailable. Refresh the groups and select one again." : "The organization or airtime account is unavailable.")
    : status === 500 && isCampaign ? `The campaign could not be queued. ${review}`
    : `The ${kind} result could not be confirmed. ${review}`;
  // Supply operation-specific fallbacks for APIs that return an empty body.
  const detail = apiErrorMessage(error, fallback);
  const body = error?.response?.data;
  const hasDetail = body && (body.error || body.errors || body.msg || body.message);
  const message = !status ? (detail === fallback ? fallback : `${detail} ${fallback}`)
    : hasDetail || status === 401 || status === 403 ? detail : fallback;
  return Object.assign(new Error(message), { status });
}

export async function CreateAirtimeCampaign(form) {
  const payload = airtimeCampaignPayload(form);
  const { url, config } = await sendConfig(form.org_id);
  try {
    const response = await axios.post(`${url}/airtime/campaign`, payload, config);
    if (response.status !== 202 || response.data?.error || response.data?.errors || response.data?.status === "FAILED" || !response.data?.campaign?.id) {
      if (response.data?.error || response.data?.errors) throw { response };
      throw new Error("The campaign service returned an unexpected response.");
    }
    return response;
  } catch (error) {
    throw backgroundError(error, "campaign");
  } finally {
    refreshOrganization(form.org_id);
    refreshOrganization(form.org_id, "airtime-campaigns-updated");
  }
}

export async function sendCsvAirtimeRewards({ org_id, contacts, sharedAmount, rewardType, message, senderId }) {
  if (!contacts || typeof contacts.text !== "function") throw new Error("Select a CSV file first.");
  const parsed = parseAirtimeCsv(await contacts.text());
  previewAirtimeCsv(parsed, sharedAmount, rewardType);
  const sms = optionalSmsFields(message, senderId);
  const { url, config } = await sendConfig(org_id);
  const data = new FormData();
  data.append("service", "AIRTIME");
  data.append("contacts", contacts);
  if (!parsed.hasAmountColumn) data.append("airtime_amount", String(sharedAmount).trim());
  for (const [key, value] of Object.entries(sms)) data.append(key, String(value));
  // authHeaders defaults to JSON. Remove that header so the browser supplies
  // the multipart boundary for this File upload.
  const headers = Object.fromEntries(Object.entries(config?.headers || {}).filter(([key]) => key.toLowerCase() !== "content-type"));
  requireCurrentOrganization(org_id);
  try {
    const response = await axios.post(`${url}/batchreward`, data, { ...config, headers });
    if (response.status !== 200 || response.data?.error || response.data?.errors || response.data?.status === "FAILED" || !response.data?.message) {
      if (response.data?.error || response.data?.errors) throw { response };
      throw new Error("The CSV batch service returned an unexpected response.");
    }
    return response;
  } catch (error) {
    throw backgroundError(error, "CSV batch");
  } finally {
    refreshOrganization(org_id);
  }
}

async function readList(orgId, path, page, size, searchParams = {}) {
  const externalId = await resolveAirtimeOrganization(orgId);
  const config = await authHeaders();
  requireCurrentOrganization(orgId);
  const params = new URLSearchParams({ ...searchParams, page: String(page), size: String(size), orderby: "created_at desc" });
  const response = await axios.get(`${apiUrl.GET_AIRTIME}/${encodeURIComponent(externalId)}/${path}?${params}`, config);
  if (!Array.isArray(response.data?.data) || typeof response.data.count !== "number") throw new Error("The airtime list response is invalid. Refresh and try again.");
  return response;
}

export async function GetAirtimeCampaigns(orgId, page = 1, size = 20, searchParams = {}) {
  try { return await readList(orgId, "airtime/campaign", page, size, searchParams); }
  catch (error) { throw new Error(apiErrorMessage(error, error.message || "Unable to load airtime campaigns.")); }
}

export async function GetAirtimeGroups(orgId) {
  const groups = [];
  try {
    for (let page = 1; ; page++) {
      const response = await readList(orgId, "group", page, 20);
      groups.push(...response.data.data);
      if (groups.length >= response.data.count) return groups;
      if (!response.data.data.length) throw new Error("The contact group list is incomplete. Refresh and try again.");
    }
  } catch (error) { throw new Error(apiErrorMessage(error, error.message || "Unable to load contact groups.")); }
}
