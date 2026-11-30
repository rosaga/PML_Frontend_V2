"use client";

import React from "react";
import Dialog from "@mui/material/Dialog";
import { Check, Clock3, Loader2, X } from "lucide-react";
import { formatKES } from "@/lib/payments/sms-checkout";

export const paymentPrimaryButton = "min-h-11 w-full rounded-lg bg-orange-400 px-5 py-2.5 text-sm font-medium text-white hover:bg-orange-500 focus:outline-none focus:ring-4 focus:ring-orange-300 disabled:cursor-not-allowed disabled:opacity-60";
export const paymentSecondaryButton = "min-h-11 w-full rounded-lg bg-gray-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-gray-800 focus:outline-none focus:ring-4 focus:ring-gray-300 disabled:cursor-not-allowed disabled:opacity-60";

export default function SmsPaymentDialog({ open = true, title, onClose, busy = false, popupOpening = false, children, footer }) {
  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm"
      disableEnforceFocus={popupOpening} disableEscapeKeyDown={busy}
      aria-labelledby="sms-payment-title"
      PaperProps={{ sx: { borderRadius: "0.5rem", backgroundImage: "none" } }}>
      <div className="bg-white text-gray-900 dark:bg-gray-700 dark:text-white">
        <div className="flex items-center justify-between border-b border-gray-200 p-4 md:p-5 dark:border-gray-600">
          <h2 id="sms-payment-title" className="text-xl font-semibold">{title}</h2>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Close payment dialog"
            className="ml-3 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-300 disabled:opacity-40 dark:hover:bg-gray-600 dark:hover:text-white">
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="space-y-5 p-4 md:p-5">{children}</div>
        {footer && <div className="flex flex-col-reverse gap-3 border-t border-gray-200 p-4 sm:flex-row md:p-5 dark:border-gray-600">{footer}</div>}
      </div>
    </Dialog>
  );
}

export function SmsPaymentSummary({ packageTitle, units, amount, reference }) {
  return (
    <dl className="divide-y divide-gray-200 rounded-lg border border-gray-200 text-sm dark:divide-gray-600 dark:border-gray-600">
      {packageTitle && <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-gray-500 dark:text-gray-300">Package</dt><dd className="font-medium">{packageTitle}</dd></div>}
      {Number.isFinite(Number(units)) && <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-gray-500 dark:text-gray-300">SMS units</dt><dd className="font-medium">{Number(units).toLocaleString()}</dd></div>}
      {Number.isFinite(Number(amount)) && <div className="flex justify-between gap-4 px-4 py-3"><dt className="text-gray-500 dark:text-gray-300">Amount</dt><dd className="font-semibold">{formatKES(amount)}</dd></div>}
      {reference && <div className="space-y-1 px-4 py-3"><dt className="text-gray-500 dark:text-gray-300">Reference</dt><dd className="break-all font-medium">{reference}</dd></div>}
    </dl>
  );
}

export function SmsPaymentNotice({ state, children }) {
  const Icon = state === "success" ? Check : state === "failure" ? X : state === "loading" ? Loader2 : Clock3;
  const color = state === "success" ? "bg-green-100 text-green-600" : state === "failure" ? "bg-red-100 text-red-600" : "bg-orange-100 text-orange-600";
  return (
    <div className="text-center" role="status">
      <div className={`mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full ${color}`}>
        <Icon size={28} className={state === "loading" ? "animate-spin" : undefined} aria-hidden="true" />
      </div>
      <p className="mx-auto max-w-md text-sm leading-6 text-gray-600 dark:text-gray-300">{children}</p>
    </div>
  );
}
