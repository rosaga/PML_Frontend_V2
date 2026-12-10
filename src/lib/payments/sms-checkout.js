export const SMS_TOPUP_PATH = "/apps/sms/sms-topup";
export const SMS_PAYMENT_HISTORY_PATH = "/apps/sms/transactions";
export const SMS_PAYMENT_RESULT_PARAM = "sms_payment_reference";
export const MAX_SMS_UNITS = 10_000_000;

// Temporary checkout prices requested for testing. Set false to restore normal offers.
export const SMS_TEST_PRICING = true;

const standardPackages = [
  { id: 1, title: "Basic", code: "BASIC_PACKAGE", rateMinor: 65, minUnits: 10000, maxUnits: 99000, minAmount: 6500 },
  { id: 2, title: "Plus", code: "PLUS_PACKAGE", rateMinor: 50, minUnits: 100000, maxUnits: 299000, minAmount: 50000 },
  { id: 3, title: "Premium", code: "PREMIUM_PACKAGE", rateMinor: 45, minUnits: 300001, maxUnits: 999000, minAmount: 135000 },
  { id: 4, title: "Premium Plus", code: "PREMIUM_PLUS_PACKAGE", rateMinor: 25, minUnits: 1000000, maxUnits: 10000000, minAmount: 250000 },
];

export const SMS_PACKAGES = standardPackages.map((pkg, index) => SMS_TEST_PRICING
  ? { ...pkg, rateMinor: (index + 1) * 100, minUnits: 1, minAmount: index + 1 }
  : pkg);

// Rates are in cents; the SMS backend expects the final amount in KES.
export const SMS_RATES_MINOR = Object.freeze(Object.fromEntries(SMS_PACKAGES.map((pkg) => [pkg.code, pkg.rateMinor])));

export function smsAmount(packageName, units) {
  const rate = Object.hasOwn(SMS_RATES_MINOR, packageName) ? SMS_RATES_MINOR[packageName] : null;
  if (!rate || !Number.isInteger(units) || units < 1 || units > MAX_SMS_UNITS) {
    throw new Error("Select a valid package and enter 1 to 10,000,000 SMS units.");
  }
  const pkg = SMS_PACKAGES.find((item) => item.code === packageName);
  if (units < pkg.minUnits || units > pkg.maxUnits) {
    throw new Error(`Enter ${pkg.minUnits.toLocaleString()} to ${pkg.maxUnits.toLocaleString()} units for the ${pkg.title} package.`);
  }
  return (units * rate) / 100;
}

export function formatKES(amount) {
  return `KES ${Number(amount).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function smsCheckoutPayload({ packageName, units, phone = "", callbackUrl }) {
  const payload = {
    package: packageName,
    units,
    amount: smsAmount(packageName, units),
    currency: "KES",
    callback_url: callbackUrl,
  };
  if (phone.trim()) {
    let digits = phone.replace(/\D/g, "");
    if (/^0[17]\d{8}$/.test(digits)) digits = `254${digits.slice(1)}`;
    if (/^[17]\d{8}$/.test(digits)) digits = `254${digits}`;
    if (!/^254[17]\d{8}$/.test(digits)) throw new Error("Enter a valid Kenyan mobile number or leave it blank.");
    payload.msisdn = digits;
  }
  return payload;
}

export function safeSmsReturnPath(value) {
  if (typeof value !== "string" || !value.startsWith("/apps/sms/") || /[\\\u0000-\u001f]/.test(value)) return SMS_TOPUP_PATH;
  try {
    const url = new URL(value, "https://sms.local");
    if (url.origin !== "https://sms.local" || !url.pathname.startsWith("/apps/sms/") || url.pathname.startsWith("/apps/sms/payments/return")) return SMS_TOPUP_PATH;
    url.searchParams.delete(SMS_PAYMENT_RESULT_PARAM);
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return SMS_TOPUP_PATH;
  }
}

export function smsCallbackUrl(origin, returnTo) {
  const url = new URL("/apps/sms/payments/return", origin);
  url.searchParams.set("returnTo", safeSmsReturnPath(returnTo));
  return url.href;
}

export function smsResultPath(returnTo, reference) {
  const url = new URL(safeSmsReturnPath(returnTo), "https://sms.local");
  url.searchParams.set(SMS_PAYMENT_RESULT_PARAM, reference);
  return `${url.pathname}${url.search}${url.hash}`;
}

export function paystackCheckoutUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "checkout.paystack.com" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export function saveSmsCheckout(checkout) {
  try {
    sessionStorage.setItem(`sms_payment_checkout:${checkout.reference}`, JSON.stringify(checkout));
    sessionStorage.setItem("sms_payment_reference", checkout.reference);
  } catch {
    // The callback URL also carries the return path when browser storage is unavailable.
  }
}

export function readSmsCheckout(reference) {
  try {
    const checkout = JSON.parse(sessionStorage.getItem(`sms_payment_checkout:${reference}`) || "null");
    return checkout?.reference === reference ? checkout : null;
  } catch {
    return null;
  }
}

export function smsPaymentState(payment) {
  const status = String(payment?.status || "").toUpperCase();
  if (["SUCCESS", "SUCCESSFUL", "COMPLETED"].includes(status)) return "success";
  if (["FAILED", "FAILURE", "CANCELLED", "CANCELED", "ABANDONED", "REVERSED"].includes(status)) return "failure";
  return "pending";
}
