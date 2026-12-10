"use client";

import { useEffect, useRef, useState } from "react";
import { initializePayment, paymentErrorMessage } from "@/app/api/actions/payments/payments";
import { getActiveOrganizationId } from "@/lib/airtime/organization";
import { paymentUserId, paystackCheckoutUrl, savePaymentCheckout } from "./checkout";

export default function useHostedCheckout(service, orgId) {
  const active = useRef(false);
  const inFlight = useRef(false);
  const request = useRef(null);
  const checkout = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [errorStatus, setErrorStatus] = useState(0);
  const [readyCheckout, setReadyCheckout] = useState(null);

  useEffect(() => {
    active.current = true;
    return () => { active.current = false; request.current?.abort(); };
  }, []);

  const current = (userId) => active.current && getActiveOrganizationId() === orgId && paymentUserId() === userId;

  const openCheckout = (context) => {
    if (!current(context.userId) || context.orgId !== orgId) return;
    const url = paystackCheckoutUrl(context.authorizationUrl);
    if (!url) throw new Error("Checkout is unavailable. Check payment history before trying again.");
    setBusy(true);
    try {
      window.location.assign(url);
      setError("Checkout is ready. If it did not open, continue the same payment below.");
    } catch {
      setError("Checkout could not open. Continue the same payment below, or review payment history.");
    } finally { setBusy(false); }
  };

  const startCheckout = async (purchase) => {
    if (inFlight.current) return;
    const userId = paymentUserId();
    if (!current(userId)) return;
    if (checkout.current) return openCheckout(checkout.current);
    inFlight.current = true;
    request.current = new window.AbortController();
    setBusy(true);
    setError("");
    setErrorStatus(0);
    try {
      const result = await initializePayment({ service, orgId, purchase, signal: request.current.signal });
      if (!current(userId) || request.current.signal.aborted) return;
      const context = {
        userId, orgId, externalOrgId: result.organizationExternalId, service,
        reference: result.reference, paymentId: result.payment.id,
        authorizationUrl: result.authorization_url, amount: purchase.amount,
        returnTo: `${window.location.pathname}${window.location.search}${window.location.hash}`,
      };
      checkout.current = context;
      setReadyCheckout(context);
      savePaymentCheckout(context);
      openCheckout(context);
    } catch (failure) {
      if (!current(userId) || request.current.signal.aborted) return;
      const status = failure?.response?.status ?? failure?.status ?? 0;
      const message = paymentErrorMessage(failure);
      setError(status ? message : `${message} The result is unconfirmed; check payment history before trying again.`);
      setErrorStatus(status);
    } finally {
      inFlight.current = false;
      if (current(userId)) setBusy(false);
    }
  };

  return { busy, error, errorStatus, checkout: readyCheckout, startCheckout, continueCheckout: () => checkout.current && openCheckout(checkout.current) };
}
