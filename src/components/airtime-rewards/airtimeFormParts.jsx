"use client";

import React, { useCallback } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import { GetActiveSenderId } from "@/app/api/actions/senderId/senderId";
import { GetAirtimeAccounts } from "@/app/api/actions/airtimeReward/airtimeSettings";
import { resolveAirtimeOrganization } from "@/lib/airtime/organization";
import { useOrganizationQuery } from "@/lib/airtime/useOrganizationQuery";

export const airtimeInputClass = "block w-full rounded-lg border border-gray-300 bg-gray-50 p-2.5 text-sm text-gray-900 disabled:opacity-60";
export const airtimeSubmitClass = "rounded-lg bg-[#E88A17] px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50";

export function AirtimeDialog({ title, titleId, titleAction, maxWidth = "md", closeModal, pending, children }) {
  return <Dialog open onClose={() => { if (!pending) closeModal(); }} fullWidth maxWidth={maxWidth} aria-labelledby={titleId}>
    <DialogTitle id={titleId}>{titleAction ? <span className="flex flex-wrap items-center justify-between gap-3"><span className="font-semibold">{title}</span>{titleAction}</span> : title}</DialogTitle>
    <DialogContent dividers>{children}</DialogContent>
  </Dialog>;
}

export function AirtimeAccessNotice({ access }) {
  if (!access.orgId) return <p role="alert">Select an organization first.</p>;
  if (access.loading) return <p role="status">Checking airtime permissions…</p>;
  if (access.error) return <p role="alert" className="text-red-600">{access.error} <button type="button" className="underline" onClick={access.refresh}>Refresh permissions</button></p>;
  if (!access.canSend) return <p role="alert">You need airtime_rewards:send permission to send airtime.</p>;
  return null;
}

export function AirtimeBalanceSummary({ enabled }) {
  const query = useOrganizationQuery(GetAirtimeAccounts, { enabled, events: "airtime-updated" });
  const account = query.data?.[0];
  return <div className="rounded-lg bg-orange-50 p-3 text-sm text-gray-800">
    {query.loading ? "Loading current airtime balance…" : query.error ? <span role="alert">{query.error} <button type="button" className="underline" onClick={query.refresh}>Refresh balance</button></span>
      : account ? `Current airtime balance: KES ${Number(account.units).toLocaleString("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : "No airtime account balance is available."}
    <a className="ml-2 underline" href="/apps/airtime/airtime-topup">Top up airtime</a>
  </div>;
}

export function AirtimeSmsFields({ enabled, onToggle, message, onMessage, senderId, onSender, canSend, showToggle = true }) {
  const load = useCallback(async (orgId) => {
    const externalId = await resolveAirtimeOrganization(orgId);
    const response = await GetActiveSenderId(externalId);
    if (response.errors) throw new Error(response.errors._error);
    const senders = Array.isArray(response.data) ? response.data : response.data?.data;
    if (!Array.isArray(senders)) throw new Error("Unable to load sender names.");
    return senders;
  }, []);
  const query = useOrganizationQuery(load, { enabled: enabled && canSend });
  return <div className="space-y-3">
    {showToggle && <label className="flex items-center gap-2 text-sm"><input id="airtime-sms-enabled" type="checkbox" checked={enabled} onChange={(event) => onToggle(event.target.checked)} />Send an optional SMS after successful airtime delivery</label>}
    {enabled && <>
      <label className="block text-sm" htmlFor="airtime-sender">{showToggle ? "Sender name" : "Select Sender Name"}
        <select id="airtime-sender" className={`${airtimeInputClass} mt-2`} value={senderId} required={showToggle} onChange={(event) => onSender(event.target.value)}>
          <option value="">{query.loading ? "Loading sender names…" : "Select Sender Name"}</option>
          {(query.data || []).map((sender) => <option key={sender.service_id} value={sender.service_id}>{sender.sendername}</option>)}
        </select>
      </label>
      {query.error && <p role="alert" className="text-sm text-red-600">{query.error} <button type="button" className="underline" onClick={query.refresh}>Refresh sender names</button></p>}
      {(showToggle || senderId) && <label className="block text-sm" htmlFor="airtime-sms-message">{showToggle ? "SMS message" : "Message to Customers"}
        <textarea id="airtime-sms-message" rows={3} required className={`${airtimeInputClass} mt-2`} value={message} onChange={(event) => onMessage(event.target.value)} />
      </label>}
    </>}
  </div>;
}
