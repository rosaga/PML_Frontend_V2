"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { isSessionExpired } from "@/utils/auth";
import { findPayment, paymentErrorMessage } from "@/app/api/actions/payments/payments";
import { getActiveOrganizationId } from "@/lib/airtime/organization";
import usePaymentAccess from "@/lib/payments/usePaymentAccess";
import {
  PAYMENT_RETURN_PATH, PAYMENT_HISTORY_PATH, readPaymentCheckout, paymentUserId,
  rememberPaymentReturn, clearPaymentReturn,
} from "@/lib/payments/checkout";

function ReturnResult({ reference, returnTo }) {
  const router = useRouter();
  const access = usePaymentAccess();
  const orgId = access.orgId;
  const [result, setResult] = useState({ state: "loading" });
  const userId = paymentUserId();

  useEffect(() => {
    const controller = new window.AbortController();
    const current = () => !controller.signal.aborted && getActiveOrganizationId() === orgId && paymentUserId() === userId;
    const update = (value) => setResult({ ...value, orgId, reference, userId });
    update({ state: "loading" });
    if (!orgId) {
      rememberPaymentReturn(returnTo);
      update({ state: "unconfirmed", message: "Choose the organization used for this payment to view its record." });
    } else if (!reference?.trim()) {
      clearPaymentReturn();
      update({ state: "unconfirmed", message: "No payment reference was returned. Check payment history before trying again." });
    } else if (!access.loading) {
      clearPaymentReturn();
      const checkout = readPaymentCheckout(reference);
      if (checkout?.orgId && checkout.orgId !== orgId) {
        update({ state: "unconfirmed", message: "The selected organization differs from the one used for this checkout. Select the original organization to review it." });
      } else if (access.error || !access.canRead) {
        update({ state: "unconfirmed", message: access.error || "You need finance:read permission to view this organization's payment record.", status: /sign in/i.test(access.error) ? 401 : 403 });
      } else {
        findPayment(orgId, reference, controller.signal).then((payment) => {
          if (!current()) return;
          if (!payment || checkout?.paymentId && String(checkout.paymentId) !== String(payment.id)) {
            update({ state: "unconfirmed", message: "No accessible payment record matches this reference in the selected organization. Check payment history before trying again." });
          } else {
            // Even a forged success flag or a legacy SUCCESS record cannot verify this Paystack checkout.
            update({ state: "pending", payment });
          }
        }).catch((error) => {
          if (current()) update({ state: "unconfirmed", message: paymentErrorMessage(error), status: error?.response?.status ?? error?.status });
        });
      }
    }
    return () => controller.abort();
  }, [orgId, reference, userId, access.loading, access.canRead, access.error, returnTo]);

  const visible = result.orgId === orgId && result.reference === reference && result.userId === userId ? result : { state: "loading" };
  const heading = visible.state === "pending" ? "Payment confirmation pending" : visible.state === "loading" ? "Checking payment record" : "Payment result unconfirmed";
  const message = visible.state === "pending"
    ? "Check payment history before trying again."
    : visible.state === "loading" ? null : visible.message;
  const chooseAccount = `/user-orgs?${new URLSearchParams({ returnTo })}`;
  const goBack = () => {
    const path = readPaymentCheckout(reference)?.returnTo;
    if (path?.startsWith("/apps/") && !path.includes("\\")) router.replace(path);
    else router.back();
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-gray-50 px-4 py-12">
      <section className="w-full max-w-xl rounded-2xl border border-gray-200 bg-white p-8 shadow-sm" aria-labelledby="payment-return-heading">
        <p className="mb-6 font-semibold text-[#001F3D]">Peak Mobile</p>
        <h1 id="payment-return-heading" className="text-2xl font-semibold text-gray-900">{heading}</h1>
        {message && <p role="status" className="mt-4 leading-7 text-gray-600">{message}</p>}
        {reference && <p className="mt-5 break-all text-sm text-gray-600">Reference: <span className="font-mono">{reference}</span></p>}
        <div className="mt-8 flex flex-wrap gap-4">
          <button type="button" onClick={goBack} className="rounded-lg bg-[#001F3D] px-5 py-3 text-sm font-semibold text-white">Go back</button>
          <Link href={PAYMENT_HISTORY_PATH} className="px-2 py-3 text-sm font-semibold text-orange-700 underline">View payment history</Link>
          <Link href={chooseAccount} onClick={() => rememberPaymentReturn(returnTo)} className="px-2 py-3 text-sm font-semibold text-orange-700 underline">Choose organization</Link>
          {visible.status === 401 && <Link href={`/signin?${new URLSearchParams({ returnTo })}`} onClick={() => rememberPaymentReturn(returnTo)} className="px-2 py-3 text-sm font-semibold underline">Sign in again</Link>}
        </div>
      </section>
    </main>
  );
}

function PaymentReturnGate() {
  const router = useRouter();
  const params = useSearchParams();
  const reference = params.get("reference");
  const returnTo = `${PAYMENT_RETURN_PATH}${params.toString() ? `?${params.toString()}` : ""}`;
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    if (isSessionExpired()) {
      rememberPaymentReturn(returnTo);
      router.replace(`/signin?${new URLSearchParams({ returnTo })}`);
    } else { setAuthenticated(true); }
  }, [router, returnTo]);

  return authenticated ? <ReturnResult reference={reference} returnTo={returnTo} /> : <p role="status" className="p-8 text-center">Restoring your payment session...</p>;
}

export default function PaymentReturnPage() {
  return <Suspense fallback={<p className="p-8 text-center">Loading payment details...</p>}><PaymentReturnGate /></Suspense>;
}
