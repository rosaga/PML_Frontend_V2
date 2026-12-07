"use client";

import Link from "next/link";
import { PAYMENT_HISTORY_PATH } from "@/lib/payments/checkout";

export function PaymentAccessNotice({ access }) {
  if (!access.orgId) return <p role="alert" className="mb-6 text-sm text-red-600">Select an organization to continue. <Link href="/user-orgs" className="underline">Choose an account</Link></p>;
  if (access.loading) return <p role="status" className="mb-6 text-sm text-gray-600">Checking payment access...</p>;
  if (access.error || !access.canManage) return <p role="alert" className="mb-6 text-sm text-red-600">{access.error || "You need finance:manage permission to purchase data or airtime for this organization."} {access.error && /sign in/i.test(access.error) && <Link href="/signin" className="underline">Sign in again</Link>}</p>;
  return null;
}

export default function CheckoutNotice({ busy, error, errorStatus, checkout, continueCheckout }) {
  if (!busy && !error && !checkout) return null;
  return (
    <div className="my-5 rounded-lg border border-orange-200 bg-orange-50 p-5 text-sm text-gray-700" role={error ? "alert" : "status"}>
      <p className="font-semibold">{busy ? "Opening secure checkout" : checkout ? "Your checkout is ready" : "Checkout could not be confirmed"}</p>
      <p className="mt-2">{busy ? "You will choose your payment method on Paystack." : error}</p>
      {checkout?.reference && <p className="mt-2 break-all">Reference: {checkout.reference}</p>}
      {!busy && <div className="mt-4 flex flex-wrap gap-4">
        {checkout && <button type="button" onClick={continueCheckout} className="font-semibold text-orange-700 underline">Continue this checkout</button>}
        {errorStatus === 401 && <Link href="/signin" className="font-semibold underline">Sign in again</Link>}
        <Link href={PAYMENT_HISTORY_PATH} className="font-semibold underline">View payment history</Link>
      </div>}
    </div>
  );
}
