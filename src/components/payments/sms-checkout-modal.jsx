"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { initializeSmsPayment, smsPaymentError } from "@/app/api/actions/payments/sms";
import { startSessionProcess } from "@/utils/auth";
import { loadPaystack } from "@/lib/payments/paystack-popup";
import { formatKES, paystackCheckoutUrl, saveSmsCheckout, safeSmsReturnPath, smsAmount, smsCallbackUrl, smsCheckoutPayload, smsResultPath } from "@/lib/payments/sms-checkout";
import SmsPaymentDialog, { paymentPrimaryButton, paymentSecondaryButton, SmsPaymentNotice, SmsPaymentSummary } from "./sms-payment-dialog";

export default function SmsCheckoutModal({ selectedPackage, onClose }) {
  const router = useRouter();
  const [units, setUnits] = useState(String(selectedPackage.minUnits));
  const [phone, setPhone] = useState("");
  const [step, setStep] = useState("units");
  const [error, setError] = useState("");
  const checkout = useRef(null);
  const inFlight = useRef(false);
  const alive = useRef(true);
  const finishSession = useRef(() => {});
  const popupTimer = useRef(null);
  const popup = useRef(null);
  const attempt = useRef(0);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.clearTimeout(popupTimer.current);
      finishSession.current();
      if (popup.current?.id) popup.current.instance.cancelTransaction(popup.current.id);
    };
  }, []);

  let amount = 0;
  let unitsError = "";
  try { amount = smsAmount(selectedPackage.code, Number(units)); }
  catch (failure) { unitsError = failure.message; }

  const busy = ["initializing", "opening", "popup"].includes(step);
  const summary = checkout.current || { units: Number(units), amount };

  const openCheckout = async () => {
    if (inFlight.current) return;
    let payload;
    try {
      payload = smsCheckoutPayload({ packageName: selectedPackage.code, units: Number(units), phone });
    } catch (failure) { setError(failure.message); return; }

    const orgId = window.localStorage.getItem("selectedAccountId");
    if (!orgId) { setError("Select an account before making a payment."); return; }
    if (checkout.current && checkout.current.orgId !== orgId) { setError("Switch back to the account used for this payment to continue checkout."); return; }

    inFlight.current = true;
    const currentAttempt = ++attempt.current;
    finishSession.current = startSessionProcess();
    setError("");
    setStep(checkout.current ? "opening" : "initializing");
    const current = () => alive.current && currentAttempt === attempt.current;
    const stop = (nextStep, message = "") => {
      if (!current()) return;
      window.clearTimeout(popupTimer.current);
      inFlight.current = false;
      finishSession.current();
      setError(message);
      setStep(nextStep);
    };
    try {
      if (!checkout.current) {
        const returnTo = safeSmsReturnPath(`${window.location.pathname}${window.location.search}${window.location.hash}`);
        const result = await initializeSmsPayment(orgId, { packageName: selectedPackage.code, units: payload.units, phone, callbackUrl: smsCallbackUrl(window.location.origin, returnTo) });
        checkout.current = { reference: result.reference, accessCode: result.access_code, authorizationUrl: paystackCheckoutUrl(result.authorization_url), orgId, packageTitle: selectedPackage.title, units: payload.units, amount: payload.amount, returnTo };
        saveSmsCheckout(checkout.current);
      }
      if (!current()) return;
      if (window.localStorage.getItem("selectedAccountId") !== orgId) return stop("unavailable", "Switch back to the account used for this payment to continue checkout.");
      if (!checkout.current.accessCode) return stop("unavailable", "Open the checkout page to complete this payment.");
      setStep("opening");
      const Paystack = await loadPaystack();
      if (!current()) return;
      const instance = new Paystack();
      popup.current = { instance };
      popupTimer.current = window.setTimeout(() => stop("unavailable", "Checkout is taking longer to open. Try again or open the checkout page."), 20000);
      instance.resumeTransaction(checkout.current.accessCode, {
        onLoad: (transaction) => {
          if (!current()) return;
          window.clearTimeout(popupTimer.current);
          popup.current = { instance, id: transaction.id };
          setStep("popup");
        },
        onSuccess: () => {
          if (!current()) return;
          popup.current = null;
          stop("returned");
          // Only our authenticated payment history can establish success.
          router.replace(smsResultPath(checkout.current.returnTo, checkout.current.reference), { scroll: false });
          onClose();
        },
        onCancel: () => { popup.current = null; stop("cancelled"); },
        onError: () => { popup.current = null; stop("unavailable", "Paystack could not load this checkout. Try again or open the checkout page."); },
      });
    } catch (failure) {
      stop(checkout.current ? "unavailable" : "failure", smsPaymentError(failure));
    }
  };

  const redirectToCheckout = () => {
    const url = paystackCheckoutUrl(checkout.current?.authorizationUrl);
    if (!url || checkout.current.orgId !== window.localStorage.getItem("selectedAccountId")) return;
    saveSmsCheckout(checkout.current);
    window.location.assign(url);
  };

  const title = step === "units" ? `Buy ${selectedPackage.title} Package` : step === "review" ? `Payment — ${selectedPackage.title} Package` : step === "cancelled" ? "Payment cancelled" : step === "failure" ? "Unable to start payment" : step === "unavailable" ? "Unable to open checkout" : "Opening Paystack";
  const inputClass = "block w-full rounded-lg border border-gray-300 bg-gray-50 p-2.5 text-sm text-gray-900 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-200 dark:border-gray-500 dark:bg-gray-600 dark:text-white";

  let footer;
  if (step === "units") footer = <><button type="button" className={paymentSecondaryButton} onClick={onClose}>Cancel</button><button type="button" className={paymentPrimaryButton} disabled={!!unitsError} onClick={() => { setError(""); setStep("review"); }}>Next</button></>;
  else if (step === "review") footer = <><button type="button" className={paymentSecondaryButton} onClick={() => setStep("units")}>Back</button><button type="button" className={paymentPrimaryButton} onClick={openCheckout}>Pay with Paystack</button></>;
  else if (!busy) footer = <><button type="button" className={paymentSecondaryButton} onClick={onClose}>Close</button><button type="button" className={paymentPrimaryButton} onClick={openCheckout}>{checkout.current ? "Continue payment" : "Try again"}</button></>;

  return (
    <SmsPaymentDialog open={step !== "popup"} title={title} onClose={onClose} busy={busy} popupOpening={step === "opening"} footer={footer}>
      {step === "units" ? <>
        <p className="text-sm text-gray-500 dark:text-gray-300">Rate: {formatKES(selectedPackage.rateMinor / 100)} per SMS · {selectedPackage.minUnits.toLocaleString()} to {selectedPackage.maxUnits.toLocaleString()} units</p>
        <div><label htmlFor="sms-checkout-units" className="mb-2 block text-sm font-medium">Number of SMS Units</label>
          <input id="sms-checkout-units" type="number" min={selectedPackage.minUnits} max={selectedPackage.maxUnits} step={1} value={units} onChange={(event) => setUnits(event.target.value)} className={inputClass} aria-invalid={!!unitsError} aria-describedby={unitsError ? "sms-units-error" : undefined} autoFocus />
          {unitsError && <p id="sms-units-error" role="alert" className="mt-2 text-sm text-red-600">{unitsError}</p>}
        </div>
        <div><label htmlFor="sms-checkout-cost" className="mb-2 block text-sm font-medium">Estimated Cost</label><input id="sms-checkout-cost" readOnly value={formatKES(amount)} className={inputClass} /></div>
      </> : <>
        {busy && <SmsPaymentNotice state="loading">{step === "initializing" ? "Preparing your payment. Please wait." : "Your payment options will open here in a moment."}</SmsPaymentNotice>}
        {step === "cancelled" && <SmsPaymentNotice state="pending">Checkout was closed before completion. You can continue the same payment when you are ready.</SmsPaymentNotice>}
        {["failure", "unavailable"].includes(step) && <SmsPaymentNotice state="failure">{error}</SmsPaymentNotice>}
        <SmsPaymentSummary packageTitle={selectedPackage.title} units={summary.units} amount={summary.amount} reference={checkout.current?.reference} />
        {step === "review" && <>
          <p className="text-sm leading-6 text-gray-600 dark:text-gray-300">Choose your payment method in the Paystack checkout.</p>
          <div><label htmlFor="sms-checkout-phone" className="mb-2 block text-sm font-medium">Mobile number <span className="font-normal text-gray-500 dark:text-gray-300">(optional)</span></label><input id="sms-checkout-phone" type="tel" autoComplete="tel" value={phone} onChange={(event) => { setPhone(event.target.value); setError(""); }} placeholder="07XX XXX XXX" className={inputClass} /></div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </>}
        {["unavailable", "cancelled"].includes(step) && checkout.current?.authorizationUrl && <button type="button" onClick={redirectToCheckout} className="text-sm font-medium text-orange-600 underline underline-offset-4 hover:text-orange-700">Open Paystack checkout page</button>}
        {step === "cancelled" && error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </>}
    </SmsPaymentDialog>
  );
}
