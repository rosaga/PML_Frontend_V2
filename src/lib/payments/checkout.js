import { jwtDecode } from "jwt-decode";
import { paystackCheckoutUrl } from "./sms-checkout";

export { paystackCheckoutUrl };
export const PAYMENT_RETURN_PATH = "/payments/return";
export const PAYMENT_RETURN_URL = "https://test.peakmobile.co.ke/payments/return";
export const PAYMENT_HISTORY_PATH = "/apps/data/payments";
const RETURN_KEY = "peak_payment_return_to";
const MAX_MINOR_AMOUNT = 999_999_999_999_999; // numeric(15,2)

export function paymentMinorAmount(value, allowZero = false) {
  const text = String(value ?? "").trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) throw new Error("Enter an amount in KES with no more than two decimal places.");
  const [whole, fraction = ""] = text.split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor) || minor > MAX_MINOR_AMOUNT || minor < (allowZero ? 0 : 1)) {
    throw new Error("Enter a valid positive payment amount within the supported limit.");
  }
  return minor;
}

export const paymentAmount = (value, allowZero = false) => paymentMinorAmount(value, allowZero) / 100;

export function sumPaymentAmounts(amounts) {
  const minor = amounts.reduce((sum, amount) => sum + paymentMinorAmount(amount, true), 0);
  if (!Number.isSafeInteger(minor) || minor > MAX_MINOR_AMOUNT) throw new Error("The purchase total exceeds the supported limit.");
  return minor / 100;
}

export function dataBundleAmount(ratePerMB, bundleSize, units) {
  const size = Number(bundleSize), quantity = Number(units);
  if (!Number.isSafeInteger(size) || size <= 0 || !Number.isSafeInteger(quantity) || quantity <= 0) throw new Error("Choose a bundle and a positive whole number of units.");
  const minor = paymentMinorAmount(ratePerMB) * size * quantity;
  if (!Number.isSafeInteger(minor) || minor > MAX_MINOR_AMOUNT) throw new Error("The bundle amount exceeds the supported limit.");
  return minor / 100;
}

export function paymentUserId() {
  try {
    const user = jwtDecode(window.localStorage.getItem("token") || "");
    return typeof user.sub === "string" && user.sub ? user.sub : typeof user.email === "string" ? user.email : null;
  } catch { return null; }
}

export function savePaymentCheckout(checkout) {
  if (!checkout.userId) return;
  try { window.sessionStorage.setItem(`peak_payment_checkout:${checkout.reference}`, JSON.stringify(checkout)); }
  catch { /* The authorized history lookup also works without browser storage. */ }
}

export function readPaymentCheckout(reference) {
  try {
    const checkout = JSON.parse(window.sessionStorage.getItem(`peak_payment_checkout:${reference}`) || "null");
    return checkout?.reference === reference && checkout.userId && checkout.userId === paymentUserId() ? checkout : null;
  } catch { return null; }
}

// Only this application's payment return route can be resumed after signing in.
export function safePaymentReturn(value) {
  if (typeof value !== "string" || (!value.startsWith(`${PAYMENT_RETURN_PATH}?`) && value !== PAYMENT_RETURN_PATH) || value.includes("\\")) return null;
  try {
    const url = new URL(value, "https://test.peakmobile.co.ke");
    return url.pathname === PAYMENT_RETURN_PATH && url.origin === "https://test.peakmobile.co.ke" ? `${url.pathname}${url.search}` : null;
  } catch { return null; }
}

export function rememberPaymentReturn(path) {
  const safe = safePaymentReturn(path);
  if (safe) {
    try { window.sessionStorage.setItem(RETURN_KEY, safe); } catch { /* URL carries the return location too. */ }
  }
  return safe;
}

export function pendingPaymentReturn() {
  if (typeof window === "undefined") return null;
  const query = safePaymentReturn(new URLSearchParams(window.location.search).get("returnTo"));
  if (query) return query;
  try { return safePaymentReturn(window.sessionStorage.getItem(RETURN_KEY)); } catch { return null; }
}

export function clearPaymentReturn() {
  try { window.sessionStorage.removeItem(RETURN_KEY); } catch { /* Storage is optional. */ }
}
