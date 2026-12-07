"use client";

import React, { useState } from "react";
import { formatMSISDN } from "@/app/api/actions/payments/payments";
import { useActiveOrganization } from "@/lib/airtime/useOrganizationQuery";
import usePaymentAccess from "@/lib/payments/usePaymentAccess";
import useHostedCheckout from "@/lib/payments/useHostedCheckout";
import { paymentAmount } from "@/lib/payments/checkout";
import CheckoutNotice, { PaymentAccessNotice } from "@/components/payments/checkout-notice";

function AirtimeTopupForm({ orgId }) {
  const access = usePaymentAccess();
  const checkout = useHostedCheckout("AIRTIME", orgId);
  const [currentStep, setCurrentStep] = useState(1);
  const [airtimeAmount, setAirtimeAmount] = useState("");
  const [totalCost, setTotalCost] = useState(0);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [amountError, setAmountError] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const locked = checkout.busy || !!checkout.checkout;

  const handleProceedFromAmount = () => {
    try {
      const amount = paymentAmount(airtimeAmount);
      if (amount < 1) throw new Error("Minimum amount is KES 1");
      if (amount > 250000) throw new Error("Maximum amount is KES 250,000");
      setTotalCost(amount);
      setAmountError("");
      setCurrentStep(3);
    } catch (error) { setAmountError(error.message); }
  };

  const handlePayment = async () => {
    if (!access.canManage || !orgId) return;
    setPaymentError("");
    const MSISDN = formatMSISDN(phoneNumber);
    if (!/^2547\d{8}$/.test(MSISDN)) {
      setPaymentError("Please enter a valid Kenyan mobile number (e.g. 0712345678).");
      return;
    }
    await checkout.startCheckout({ amount: totalCost, MSISDN });
  };

  const formatAmount = (amount) => Number(amount).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <h1 className="text-center text-3xl font-semibold mb-12">Top up your Airtime in 3 Easy Steps</h1>
      <PaymentAccessNotice access={access} />
      <CheckoutNotice {...checkout} />
      <div className="flex items-center justify-center mb-12">
        <div className="flex items-center">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold ${currentStep >= 1 ? "bg-gray-500" : "bg-gray-300"}`}>1</div>
          <span className="ml-3 mr-5 text-gray-700">Enter Amount</span>
          <span className="mx-3 text-gray-400">&#10095;</span>
        </div>
        <div className="flex items-center">
          <div className={`w-8 h-8 rounded-full flex items-center justify-center text-white font-bold ${currentStep === 3 ? "bg-orange-400" : "bg-gray-300"}`}>3</div>
          <span className="ml-3 text-gray-700">Review &amp; Pay</span>
        </div>
      </div>
      {currentStep === 1 && (
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-6">
            <label htmlFor="airtime-amount" className="block text-gray-600 mb-2 font-semibold">Amount (KES)</label>
            <input id="airtime-amount" type="number" min="1" max="250000" step="0.01" value={airtimeAmount}
              onChange={(event) => { setAirtimeAmount(event.target.value); setAmountError(""); }}
              className="block w-full bg-white border border-gray-300 rounded py-3 px-4 text-lg leading-tight focus:outline-none focus:border-orange-400"
              placeholder="Enter amount (KES 1 - 250,000)" />
            {amountError && <p role="alert" className="text-red-500 text-sm mt-2">{amountError}</p>}
          </div>
          <div className="bg-gray-100 rounded-lg p-4 mb-6">
            <p className="text-gray-600 text-sm mb-1"><strong>Minimum:</strong> KES 1</p>
            <p className="text-gray-600 text-sm mb-1"><strong>Maximum:</strong> KES 250,000</p>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <button type="button" onClick={() => { setAirtimeAmount(""); setAmountError(""); }} className="bg-gray-900 hover:bg-gray-800 text-white font-semibold py-3 px-6 rounded">Back</button>
            <button type="button" onClick={handleProceedFromAmount} className="bg-orange-400 hover:bg-orange-500 text-white font-semibold py-3 px-6 rounded">Proceed</button>
          </div>
        </div>
      )}
      {currentStep === 3 && (
        <div className="border rounded-lg p-8 mb-12 mx-auto max-w-3xl">
          <h2 className="text-2xl font-semibold text-gray-700 mb-4">Review &amp; Payment</h2>
          <div className="border rounded-lg p-6 mb-8">
            <h3 className="text-xl font-semibold text-gray-700 mb-4">Airtime Details</h3>
            <div className="flex items-start mb-4">
              <div className="text-orange-400 mr-6" aria-hidden="true">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="5" y="2" width="14" height="20" rx="2" ry="2" /><line x1="12" y1="18" x2="12.01" y2="18" />
                </svg>
              </div>
              <div className="flex-grow">
                <div className="flex justify-between mb-3"><span>Airtime Top-up</span><span>KES {formatAmount(airtimeAmount)}</span></div>
                <div className="border-t pt-3 mt-3 font-bold flex justify-between text-orange-500"><span>Total</span><span>KES {formatAmount(totalCost)}</span></div>
              </div>
            </div>
          </div>
          <p className="mb-6 text-sm text-gray-600">Choose your payment method on the secure Paystack checkout page.</p>
          <div className="mb-8">
            <label htmlFor="airtime-phone" className="block text-gray-600 mb-2 font-semibold">Enter Phone Number</label>
            <input id="airtime-phone" type="tel" autoComplete="tel" value={phoneNumber} disabled={locked}
              onChange={(event) => { setPhoneNumber(event.target.value); setPaymentError(""); }}
              className="block w-full bg-white border border-gray-300 rounded py-3 px-4 leading-tight focus:outline-none focus:border-orange-400" placeholder="0712345678" />
            {paymentError && <p role="alert" className="text-red-500 text-sm mt-2">{paymentError}</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <button type="button" onClick={() => { setCurrentStep(1); setPaymentError(""); }} disabled={locked}
              className="bg-gray-900 hover:bg-gray-800 text-white font-semibold py-3 px-6 rounded disabled:opacity-50">Back</button>
            <button type="button" onClick={handlePayment} disabled={checkout.busy || !access.canManage}
              className="bg-orange-400 hover:bg-orange-500 text-white font-semibold py-3 px-6 rounded disabled:bg-gray-400 disabled:cursor-not-allowed">
              {checkout.busy ? "Opening secure checkout..." : checkout.checkout ? "Continue checkout" : "Pay with Paystack"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AirtimeTopupPage() {
  const orgId = useActiveOrganization();
  return <AirtimeTopupForm key={orgId || "no-organization"} orgId={orgId} />;
}
