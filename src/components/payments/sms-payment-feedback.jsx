"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { findSmsPayment, smsPaymentError } from "@/app/api/actions/payments/sms";
import { readSmsCheckout, safeSmsReturnPath, SMS_PAYMENT_HISTORY_PATH, SMS_PAYMENT_RESULT_PARAM, smsPaymentState } from "@/lib/payments/sms-checkout";
import SmsPaymentDialog, { paymentPrimaryButton, paymentSecondaryButton, SmsPaymentNotice, SmsPaymentSummary } from "./sms-payment-dialog";

export default function SmsPaymentFeedback() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const reference = searchParams.get(SMS_PAYMENT_RESULT_PARAM);
  const [status, setResult] = useState({ state: "loading" });
  const result = status.reference === reference ? status : { state: "loading" };
  const controller = useRef(null);

  const checkStatus = useCallback(async () => {
    if (!reference) return;
    controller.current?.abort();
    const request = new AbortController();
    controller.current = request;
    const checkout = readSmsCheckout(reference);
    const orgId = window.localStorage.getItem("selectedAccountId");
    setResult({ state: "loading", checkout, reference });
    if (!orgId || (checkout?.orgId && checkout.orgId !== orgId)) {
      setResult({ state: "error", checkout, reference, error: "Select the account used for this payment to check its status." });
      return;
    }
    try {
      const payment = await findSmsPayment(orgId, reference, request.signal);
      if (request.signal.aborted || window.localStorage.getItem("selectedAccountId") !== orgId) return;
      const state = smsPaymentState(payment);
      setResult({ state, checkout, payment, reference });
      if (state === "success") window.dispatchEvent(new Event("sms-payment-updated"));
    } catch (error) {
      if (!request.signal.aborted) setResult({ state: "error", checkout, reference, error: smsPaymentError(error) });
    }
  }, [reference]);

  useEffect(() => {
    checkStatus();
    window.addEventListener("organization-changed", checkStatus);
    return () => { controller.current?.abort(); window.removeEventListener("organization-changed", checkStatus); };
  }, [checkStatus]);

  if (!reference) return null;
  const title = result.state === "success" ? "Payment successful" : result.state === "failure" ? "Payment failed" : result.state === "error" ? "Unable to check payment" : "Awaiting payment confirmation";
  const message = result.state === "success"
    ? "Your payment has been confirmed. SMS units will be available once the recharge is approved."
    : result.state === "failure"
      ? "This payment was not completed. Check your payment history before making another payment."
      : result.state === "error"
        ? result.error
        : result.state === "loading"
          ? "Checking the status of your payment."
          : "We are waiting for confirmation of your payment. You can check again here or view your payment history.";
  const close = () => {
    controller.current?.abort();
    router.replace(safeSmsReturnPath(`${pathname}?${searchParams.toString()}${window.location.hash}`), { scroll: false });
  };
  const history = () => router.push(SMS_PAYMENT_HISTORY_PATH);
  return (
    <SmsPaymentDialog title={title} onClose={close} footer={<>
      <button type="button" className={paymentSecondaryButton} onClick={close}>Close</button>
      {["pending", "loading", "error"].includes(result.state)
        ? <button type="button" className={paymentPrimaryButton} onClick={checkStatus} disabled={result.state === "loading"}>{result.state === "loading" ? "Checking..." : "Check status"}</button>
        : <button type="button" className={paymentPrimaryButton} onClick={history}>Payment history</button>}
    </>}>
      <SmsPaymentNotice state={result.state === "error" ? "failure" : result.state}>{message}</SmsPaymentNotice>
      <SmsPaymentSummary packageTitle={result.checkout?.packageTitle || result.payment?.package} units={result.payment?.units ?? result.checkout?.units} amount={result.payment?.amount ?? result.checkout?.amount} reference={reference} />
      {["pending", "loading", "error"].includes(result.state) && <button type="button" onClick={history} className="text-sm font-medium text-orange-600 underline underline-offset-4 hover:text-orange-700">View payment history</button>}
    </SmsPaymentDialog>
  );
}
