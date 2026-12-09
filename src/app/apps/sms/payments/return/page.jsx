"use client";

import React, { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { readSmsCheckout, safeSmsReturnPath, smsResultPath, SMS_TOPUP_PATH } from "@/lib/payments/sms-checkout";
import SmsPaymentDialog, { paymentPrimaryButton, SmsPaymentNotice } from "@/components/payments/sms-payment-dialog";

export default function SmsPaymentReturnPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState("");

  useEffect(() => {
    const reference = searchParams.get("reference") || searchParams.get("trxref");
    if (!reference || (searchParams.get("reference") && searchParams.get("trxref") && searchParams.get("reference") !== searchParams.get("trxref"))) {
      setError("The payment reference was not returned. Check your payment history before trying again.");
      return;
    }
    const checkout = readSmsCheckout(reference);
    const returnTo = safeSmsReturnPath(checkout?.returnTo || searchParams.get("returnTo"));
    // Query parameters and provider callbacks never establish payment success.
    router.replace(smsResultPath(returnTo, reference));
  }, [router, searchParams]);

  return (
    <div className="lg:ml-64 p-4">
      <SmsPaymentDialog title={error ? "Unable to return to payment" : "Returning to your page"} onClose={() => router.replace(SMS_TOPUP_PATH)} busy={!error}
        footer={error && <button type="button" className={paymentPrimaryButton} onClick={() => router.replace("/apps/sms/transactions")}>View payment history</button>}>
        <SmsPaymentNotice state={error ? "failure" : "loading"}>{error || "Please wait while we return you to your payment."}</SmsPaymentNotice>
      </SmsPaymentDialog>
    </div>
  );
}
