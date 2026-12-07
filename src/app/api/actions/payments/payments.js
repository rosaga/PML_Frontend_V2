import axios from "axios";
import { authHeaders } from "../../utils/headers/headers";
import apiUrl from "../../utils/apiUtils/apiUrl";
import { resolveAirtimeOrganization } from "@/lib/airtime/organization";
import { paymentAmount, sumPaymentAmounts, paystackCheckoutUrl, PAYMENT_RETURN_URL } from "@/lib/payments/checkout";

export { getSmsPayments } from "./sms";

export function paymentErrorMessage(error) {
  const status = error?.response?.status ?? error?.status;
  if (status === 401) return "Your session has expired. Sign in again to continue.";
  if (status === 403) return "You do not have finance permission to make or view payments for this organization.";
  if (status === 404) return "The selected organization or payment was not found.";
  const detail = error?.response?.data?.error;
  const message = typeof detail === "string" && detail.trim() ? detail : error?.message;
  if (status === 400 || status === 422) return message || "Check the purchase amount and details.";
  if (status === 503) return message || "Paystack checkout is currently unavailable. Please try again later.";
  if (status === 502) return `${typeof detail === "string" && detail.trim() ? detail : "Paystack could not open checkout."} The purchase may remain pending. Check payment history before trying again.`;
  if (status === 500) return `${typeof detail === "string" && detail.trim() ? detail : "The payment service encountered an error."} Check payment history before trying again.`;
  return message || "Checkout could not be confirmed. Check payment history before trying again.";
}

async function paymentConfig() {
  const config = await authHeaders();
  if (!config?.headers?.Authorization || /^Bearer\s+(null|undefined)?$/i.test(config.headers.Authorization)) {
    throw Object.assign(new Error("Sign in again to continue."), { status: 401 });
  }
  return config;
}

async function paymentUrl(orgId) {
  if (!orgId) throw new Error("Select an organization before making or viewing payments.");
  const externalId = await resolveAirtimeOrganization(orgId);
  return { url: `${apiUrl.MAKE_PAYMENT.replace(/\/+$/, "")}/${encodeURIComponent(externalId)}`, externalId };
}

export async function initializePayment({ service, orgId, purchase, signal }) {
  if (!["DATA", "AIRTIME"].includes(service)) throw new Error("Choose data or airtime checkout.");
  const freeTrial = service === "DATA" && purchase.package === "FREE TRIAL";
  const payload = { amount: paymentAmount(purchase.amount, freeTrial), currency: purchase.currency ?? "KES", callback_url: PAYMENT_RETURN_URL };
  if (purchase.MSISDN) payload.MSISDN = purchase.MSISDN;
  if (purchase.channels !== undefined) payload.channels = purchase.channels;
  if (service === "AIRTIME" && !payload.MSISDN) throw new Error("Phone number is required.");
  if (service === "DATA") {
    if (!purchase.package || !Array.isArray(purchase.bundles) || !purchase.bundles.length) throw new Error("Select a data package and bundles.");
    payload.package = purchase.package;
    payload.bundles = purchase.bundles.map((bundle) => {
      const units = Number(bundle.units);
      if (!bundle.bundle_type || !Number.isSafeInteger(units) || units <= 0) throw new Error("Choose a bundle and a positive whole number of units.");
      return { bundle_type: bundle.bundle_type, units, amount: paymentAmount(bundle.amount, freeTrial) };
    });
  }
  const config = await paymentConfig();
  const { url, externalId } = await paymentUrl(orgId);
  if (signal?.aborted) throw new Error("The selected organization changed.");
  const { data } = await axios.post(`${url}${service === "AIRTIME" ? "/airtime" : ""}`, payload, { ...config, signal });
  if (freeTrial) {
    if (data?.payment?.status !== "SUCCESS") throw new Error("Free trial provisioning could not be confirmed. Check payment history.");
  } else if (data?.status !== "PENDING" || !paystackCheckoutUrl(data.authorization_url) ||
      typeof data.reference !== "string" || !data.reference.trim() || typeof data.access_code !== "string" || !data.access_code.trim() ||
      !data.payment?.id || (data.payment.request_id && data.payment.request_id !== data.reference)) {
    throw new Error("Checkout details are unavailable. Check payment history before starting another payment.");
  }
  return { ...data, organizationExternalId: externalId };
}

export async function listPayments(orgId, page = 1, size = 10, filters = {}, signal) {
  const config = await paymentConfig();
  const { url } = await paymentUrl(orgId);
  const params = new URLSearchParams({ ...filters, page: String(Math.max(1, page)), size: String(Math.max(1, Math.min(100, size))), order_by: "created_at", order: "desc" });
  const { data } = await axios.get(`${url}?${params}`, { ...config, signal });
  if (!Array.isArray(data?.data) || !Number.isSafeInteger(Number(data.count)) || Number(data.count) < 0) throw new Error("Payment history could not be loaded. Please try again.");
  return { data: data.data, count: Number(data.count) };
}

export async function getPayments(orgId, page = 1, size = 10, filters = {}, signal) {
  try { return await listPayments(orgId, page, size, filters, signal); }
  catch (error) {
    if (signal?.aborted) throw error;
    return { errors: { _error: paymentErrorMessage(error) }, status: error?.response?.status ?? error?.status };
  }
}

export async function getAllPayments(orgId, filters = {}, signal) {
  const rows = [];
  let page = 1, count;
  do {
    const result = await listPayments(orgId, page++, 100, filters, signal);
    rows.push(...result.data);
    count = result.count;
    if (!result.data.length) break;
  } while (rows.length < count);
  return rows;
}

export async function findPayment(orgId, reference, signal) {
  if (typeof reference !== "string" || !reference.trim()) return null;
  const result = await listPayments(orgId, 1, 10, { eq__request_id: reference }, signal);
  return result.data.find((payment) => payment.request_id === reference) || null;
}

export async function checkPreviousPayments(orgId) {
  const result = await listPayments(orgId, 1, 1);
  return result.count > 0;
}

export async function processFreeTrialRequest(orgId, phoneNumber, selectedPackage, bundles = [], amount = 0, signal) {
  if (selectedPackage !== "FREE TRIAL") throw new Error("Select the free trial package.");
  if (await checkPreviousPayments(orgId)) throw new Error("This account is not eligible for a free trial.");
  return initializePayment({ service: "DATA", orgId, signal, purchase: {
    package: selectedPackage, amount, MSISDN: (phoneNumber || "").replace(/^\+/, ""),
    bundles: [{ bundle_type: "20", units: 5, amount: 0 }],
  } });
}

export async function processPaidPackageRequest(orgId, phoneNumber, selectedPackage, bundles = [], amount = null, signal) {
  return initializePayment({ service: "DATA", orgId, signal, purchase: {
    package: selectedPackage, amount: amount ?? sumPaymentAmounts(bundles.map((bundle) => bundle.amount)),
    MSISDN: (phoneNumber || "").replace(/^\+/, ""),
    bundles: bundles.map((bundle) => ({ bundle_type: bundle.bundle_type || bundle.code, units: bundle.units, amount: bundle.amount })),
  } });
}

export function formatMSISDN(input) {
  const digits = String(input || "").replace(/[^\d]/g, "");
  if (digits.startsWith("0") && digits.length === 10) return `254${digits.slice(1)}`;
  if (digits.length === 9 && !digits.startsWith("0")) return `254${digits}`;
  return digits;
}

export async function initiateAirtimePayment(orgId, amount, phoneNumber, signal) {
  return initializePayment({ service: "AIRTIME", orgId, signal, purchase: { amount, MSISDN: formatMSISDN(phoneNumber) } });
}
