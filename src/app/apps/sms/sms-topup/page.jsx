"use client";

import React, { useState } from "react";
import emailjs from "@emailjs/browser";
import { Send } from "lucide-react";
import SmsCheckoutModal from "@/components/payments/sms-checkout-modal";
import { SMS_PACKAGES } from "@/lib/payments/sms-checkout";

function ContactForm({ contextTitle = "Request Custom Quote", onSubmit, onCancel }) {
    const [form, setForm] = useState({
      name: "",
      email: "",
      phone: "",
      company: "",
      estimatedVolume: "",
      message: "",
    });

    const handleChange = (e) => {
      const { name, value } = e.target;
      setForm((f) => ({ ...f, [name]: value }));
    };

    const submit = (e) => {
      e.preventDefault();
      onSubmit?.(form);
    };

    return (
      <form onSubmit={submit} className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-gray-700 mb-2">Full Name</label>
            <input
              type="text"
              name="name"
              value={form.name}
              onChange={handleChange}
              required
              className="w-full p-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-300"
              placeholder="Jane Doe"
            />
          </div>
          <div>
            <label className="block text-gray-700 mb-2">Company</label>
            <input
              type="text"
              name="company"
              value={form.company}
              onChange={handleChange}
              className="w-full p-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-300"
              placeholder="Acme Ltd."
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-gray-700 mb-2">Email</label>
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={handleChange}
              required
              className="w-full p-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-300"
              placeholder="you@example.com"
            />
          </div>
          <div>
            <label className="block text-gray-700 mb-2">Phone</label>
            <input
              type="tel"
              name="phone"
              value={form.phone}
              onChange={handleChange}
              className="w-full p-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-300"
              placeholder="+254 700 000000"
            />
          </div>
        </div>

        <div>
          <label className="block text-gray-700 mb-2">Estimated Monthly SMS Volume</label>
          <input
            type="number"
            name="estimatedVolume"
            value={form.estimatedVolume}
            onChange={handleChange}
            min=""
            className="w-full p-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-300"
            placeholder="e.g. 600,000"
          />
        </div>

        <div>
          <label className="block text-gray-700 mb-2">Message</label>
          <textarea
            name="message"
            value={form.message}
            onChange={handleChange}
            rows={4}
            className="w-full p-3 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-300"
            placeholder={`Tell us more about your use case${contextTitle ? ` — ${contextTitle}` : ""}`}
          />
        </div>

        <div className="flex space-x-4 pt-2">
          <button
            type="button"
            className="w-1/2 bg-gray-100 text-gray-800 py-3 rounded-md hover:bg-gray-200 transition-colors"
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="w-1/2 bg-orange-400 text-white py-3 rounded-md hover:bg-orange-500 transition-colors"
          >
            Submit
          </button>
        </div>
      </form>
    );
  }

const SMSPricing = () => {
  const [activeTab, setActiveTab] = useState("packages");
  const [selectedPackage, setSelectedPackage] = useState(null);

  const handleContactSubmit = async (payload) => {
    const nowNairobi = new Date().toLocaleString("en-KE", { timeZone: "Africa/Nairobi" });

    const templateParams = {
      name: payload.name || payload.company || "Peak Mobile Lead",
      title: "Request Custom Quote — SMS Units",
      time: nowNairobi,
      message: [
        `Name: ${payload.name || "-"}`,
        `Email: ${payload.email || "-"}`,
        `Phone: ${payload.phone || "-"}`,
        `Company: ${payload.company || "-"}`,
        `Estimated Monthly SMS Volume: ${payload.estimatedVolume || "-"}`,
        `Source: ${payload.source || "Custom Tab"}`,
        "",
        "Message:",
        payload.message || "(no message)"
      ].join("\n"),

      reply_to: payload.email,
      to_email: "support@peakmobile.co.ke",
    };

    try {
      await emailjs.send(
        process.env.NEXT_PUBLIC_EMAILJS_SERVICE_ID_SMS,
        process.env.NEXT_PUBLIC_EMAILJS_TEMPLATE_ID_SMS,
        templateParams,
        process.env.NEXT_PUBLIC_EMAILJS_PUBLIC_KEY_SMS
      );

      alert("Your request has been sent. Our team will contact you shortly.");
    } catch (err) {
      console.error("EmailJS error:", err);
      alert("Sorry—couldn’t submit the form. Please try again.");
    }
  };


  return (
    <div className="px-4 py-8 lg:ml-64">
      <h2 className="mb-12 text-center text-3xl font-semibold">Top up your SMS Units in 3 Easy Steps</h2>
      <div className="mb-8 flex justify-center gap-4">
        {["packages", "custom"].map((tab) => (
          <button key={tab} type="button" onClick={() => setActiveTab(tab)}
            className={`rounded-full px-6 py-2 font-medium transition-colors ${activeTab === tab ? "bg-orange-400 text-white" : "bg-white text-gray-700"}`}>
            {tab === "packages" ? "Packages" : "Custom"}
          </button>
        ))}
      </div>
      {activeTab === "packages" ? (
        <div className="mx-auto grid w-fit grid-cols-1 justify-items-center gap-4 sm:grid-cols-2">
          {SMS_PACKAGES.map((pkg) => (
            <div key={pkg.id} className="flex h-72 w-72 max-w-full flex-col items-center justify-between rounded-lg border border-gray-200 p-4">
              <h2 className="text-center text-lg font-semibold text-gray-800">{pkg.title}</h2>
              <Send size={32} strokeWidth={1.5} className="text-orange-400" aria-hidden="true" />
              <div className="text-center">
                <h3 className="mb-1 text-base font-medium text-gray-700">{pkg.minUnits.toLocaleString()} - {pkg.maxUnits.toLocaleString()} SMS</h3>
                <p className="mb-2 text-sm text-gray-600">{(pkg.rateMinor / 100).toFixed(2)} ksh per SMS</p>
                <p className="text-xs text-gray-500">Min: Ksh {pkg.minAmount.toLocaleString()}</p>
              </div>
              <button type="button" onClick={() => setSelectedPackage(pkg)} className="w-full rounded-md bg-orange-100 py-2 text-sm font-medium text-[#F58426] transition-opacity hover:opacity-90">Select Package</button>
            </div>
          ))}
        </div>
      ) : (
        <div className="mx-auto max-w-3xl rounded-lg border border-gray-200 p-6">
          <div className="mb-8 flex flex-col items-start justify-between border-b border-gray-200 pb-4 md:flex-row md:items-center">
            <h3 className="text-xl font-medium text-gray-700">Request Custom Quote</h3>
            <div className="mt-4 rounded-md bg-gray-200 px-4 py-2 text-gray-700 md:mt-0">Custom Rate</div>
          </div>
          <ContactForm contextTitle="Custom" onCancel={() => setActiveTab("packages")} onSubmit={(payload) => handleContactSubmit({ ...payload, source: "Custom Tab" })} />
        </div>
      )}
      {selectedPackage && <SmsCheckoutModal selectedPackage={selectedPackage} onClose={() => setSelectedPackage(null)} />}
    </div>
  );
};

export default SMSPricing;
