import axios from "axios";
import { authHeaders } from "../../utils/headers/headers";
import apiUrl from "../../utils/apiUtils/apiUrl";
import { paystackCheckoutUrl, smsCheckoutPayload } from "@/lib/payments/sms-checkout";

export function smsPaymentError(error) {
  const status = error?.response?.status || error?.status;
  if (status === 401) return "Your session has expired. Sign in again to continue.";
  if (status === 403) return "You do not have permission to make or view payments for this account.";
  if (status === 503) return "Payments are currently unavailable. Please try again later.";
  const message = error?.response?.data?.error;
  if (typeof message === "string" && message.trim()) return message;
  if (status === 500) return "Your payment record could not be created. Please try again.";
  if (status === 502) return "Paystack could not start checkout. Please try again.";
  return error?.message || "Unable to load payment details. Please try again.";
}

async function paymentHeaders() {
  const config = await authHeaders();
  const token = config?.headers?.Authorization;
  if (!token || /^Bearer\s+(null|undefined)?$/i.test(token)) {
    throw Object.assign(new Error("Sign in again to continue."), { status: 401 });
  }
  return config;
}

function paymentUrl(orgId) {
  if (!orgId) throw new Error("Select an account before making or viewing payments.");
  return `${apiUrl.SMS_MAKE_PAYMENT.replace(/\/$/, "")}/${encodeURIComponent(orgId)}`;
}

export async function initializeSmsPayment(orgId, options) {
  const url = `${paymentUrl(orgId)}/initialize`;
  const payload = smsCheckoutPayload(options);
  const config = await paymentHeaders();
  const { data } = await axios.post(url, payload, config);
  if (typeof data?.reference !== "string" || !data.reference || !paystackCheckoutUrl(data.authorization_url)) {
    throw new Error("Checkout details were not returned. Check payment history before starting another payment.");
  }
  return data;
}

export async function listSmsPayments(orgId, page = 1, size = 10, signal) {
  const url = paymentUrl(orgId);
  const config = await paymentHeaders();
  const params = new URLSearchParams({ page: String(Math.max(1, page)), size: String(Math.min(100, Math.max(1, size))) });
  const { data } = await axios.get(`${url}?${params}`, { ...config, signal });
  if (!Array.isArray(data?.data) || !Number.isFinite(Number(data.count))) throw new Error("Payment history could not be loaded. Please try again.");
  return { data: data.data, count: Number(data.count) };
}

export async function getAllSmsPayments(orgId, signal) {
  const rows = [];
  let page = 1;
  let count;
  do {
    const result = await listSmsPayments(orgId, page++, 100, signal);
    rows.push(...result.data);
    count = result.count;
    if (!result.data.length) break;
  } while (rows.length < count);
  return rows;
}

// The backend only documents page/size, so find an exact reference in local history.
// A browser callback is never treated as payment verification.
export async function findSmsPayment(orgId, reference, signal) {
  let page = 1;
  let read = 0;
  let count;
  do {
    const result = await listSmsPayments(orgId, page++, 100, signal);
    const payment = result.data.find((row) => row.request_id === reference || row.reference === reference);
    if (payment) return payment;
    read += result.data.length;
    count = result.count;
    if (!result.data.length) break;
  } while (read < count);
  return null;
}

export function filterSmsPayments(rows, filters = {}) {
  return rows.filter((row) => {
    if (filters.ilike__package && !String(row.package || "").toLowerCase().includes(String(filters.ilike__package).toLowerCase())) return false;
    if (filters.eq__status && String(row.status).toUpperCase() !== String(filters.eq__status).toUpperCase()) return false;
    if (filters.ilike__msisdn && !String(row.msisdn || "").includes(filters.ilike__msisdn)) return false;
    if (filters.gte__amount && Number(row.amount) < Number(filters.gte__amount)) return false;
    return true;
  });
}

export async function getSmsPayments(orgId, page = 1, size = 10, filters = {}, signal) {
  try {
    if (Object.keys(filters).some((key) => ["ilike__package", "eq__status", "ilike__msisdn", "gte__amount"].includes(key) && filters[key])) {
      const rows = filterSmsPayments(await getAllSmsPayments(orgId, signal), filters);
      return { data: rows.slice((page - 1) * size, page * size), count: rows.length };
    }
    return await listSmsPayments(orgId, page, size, signal);
  } catch (error) {
    if (signal?.aborted) throw error;
    return { errors: { _error: smsPaymentError(error) } };
  }
}
