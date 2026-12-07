"use client";

import React, { useState } from "react";
import { CreateAirtimeCampaign, GetAirtimeGroups } from "@/app/api/actions/airtimeReward/airtimeBulk";
import { useActiveOrganization, useOrganizationQuery } from "@/lib/airtime/useOrganizationQuery";
import { useAirtimeAccess } from "@/lib/airtime/useAirtimeAccess";
import { useAirtimeSubmission } from "@/lib/airtime/useAirtimeSubmission";
import { firstMonthlyOccurrence, nairobiTimestamp, savedCampaignStart } from "@/lib/airtime/campaign";
import { AirtimeDialog, AirtimeAccessNotice, AirtimeBalanceSummary, AirtimeSmsFields, airtimeInputClass, airtimeSubmitClass } from "@/components/airtime-rewards/airtimeFormParts";

export default function CreateAirtimeCampaignModal(props) {
  const orgId = useActiveOrganization();
  return <CampaignForm key={orgId || "none"} {...props} orgId={orgId} />;
}

function CampaignForm({ orgId, closeModal }) {
  const access = useAirtimeAccess();
  const groups = useOrganizationQuery(GetAirtimeGroups, { enabled: access.canSend });
  const submission = useAirtimeSubmission(orgId);
  const [name, setName] = useState("");
  const [groupId, setGroupId] = useState("");
  const [amount, setAmount] = useState("");
  const [scheduled, setScheduled] = useState(true);
  const [start, setStart] = useState("");
  const [interval, setInterval] = useState("once");
  const [monthlyDay, setMonthlyDay] = useState("");
  const [forever, setForever] = useState(true);
  const [occurrences, setOccurrences] = useState("3");
  const [smsEnabled, setSmsEnabled] = useState(false);
  const [message, setMessage] = useState("");
  const [senderId, setSenderId] = useState("");
  let firstMonthly = "";
  if (scheduled && start && interval === "monthly") {
    try { firstMonthly = savedCampaignStart(firstMonthlyOccurrence(nairobiTimestamp(start), Number(monthlyDay || start.slice(8, 10)))); }
    catch { /* Validate on submission while the user is entering a date. */ }
  }

  const send = (event) => {
    event.preventDefault();
    if (!access.canSend) return;
    return submission.submit(() => CreateAirtimeCampaign({
      org_id: orgId, name, group_id: groupId, airtime_amount: amount,
      scheduled: scheduled ? nairobiTimestamp(start) : undefined,
      repeat_interval: scheduled ? interval : "once",
      repeat_day_of_month: monthlyDay, repeat_forever: forever, total_occurrences: occurrences,
      content_message: smsEnabled ? message : "", sender_id: senderId,
    }), scheduled ? "Campaign scheduled. Airtime delivery will be recorded in dispatch history when it runs." : "Campaign queued for immediate processing. Check dispatch history for delivery results.");
  };

  return <AirtimeDialog title="Create airtime campaign" titleId="airtime-campaign-title" closeModal={closeModal} pending={submission.pending}>
    {submission.success ? <div className="space-y-4"><p role="status" className="text-green-700">{submission.success}</p><button className={airtimeSubmitClass} onClick={closeModal}>Done</button></div> : <form onSubmit={send} className="space-y-4">
      <p className="text-sm text-gray-600">Send one fixed KES amount to every member of a contact group.</p>
      <AirtimeAccessNotice access={access} />
      {access.canSend && <AirtimeBalanceSummary enabled={access.canSend} />}
      <fieldset disabled={submission.pending || !access.canSend} className="space-y-4">
        <label htmlFor="airtime-campaign-name" className="block text-sm">Campaign name
          <input id="airtime-campaign-name" autoFocus required maxLength={64} className={airtimeInputClass} value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label htmlFor="airtime-campaign-group" className="block text-sm">Contact group
          <select id="airtime-campaign-group" required className={airtimeInputClass} value={groupId} onChange={(event) => setGroupId(event.target.value)}>
            <option value="">{groups.loading ? "Loading groups…" : "Select a contact group"}</option>
            {(groups.data || []).map((group) => <option key={group.id} value={group.id}>{group.name} ({group.contact_count ?? 0} contacts)</option>)}
          </select>
        </label>
        {groups.error && <p role="alert" className="text-sm text-red-600">{groups.error} <button type="button" onClick={groups.refresh} className="underline">Refresh groups</button></p>}
        {!groups.loading && groups.data?.length === 0 && <p className="text-sm">Create a contact group in Recipients → Groups before scheduling.</p>}
        <label htmlFor="airtime-campaign-amount" className="block text-sm">KES per recipient
          <input id="airtime-campaign-amount" type="number" min="0.01" step="0.01" required className={airtimeInputClass} value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
        <label className="block text-sm" htmlFor="airtime-campaign-timing">Send timing
          <select id="airtime-campaign-timing" className={airtimeInputClass} value={scheduled ? "scheduled" : "immediate"} onChange={(event) => setScheduled(event.target.value === "scheduled")}>
            <option value="scheduled">Schedule for later</option><option value="immediate">Send now</option>
          </select>
        </label>
        {scheduled && <>
          <label htmlFor="airtime-campaign-start" className="block text-sm">Start date and time · Nairobi (UTC+03:00)
            <input id="airtime-campaign-start" type="datetime-local" required className={airtimeInputClass} value={start} onChange={(event) => setStart(event.target.value)} />
          </label>
          <label htmlFor="airtime-campaign-interval" className="block text-sm">Recurrence
            <select id="airtime-campaign-interval" className={airtimeInputClass} value={interval} onChange={(event) => setInterval(event.target.value)}>
              <option value="once">Once</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
            </select>
          </label>
          {interval === "weekly" && <p className="text-sm text-gray-600">Repeats on the weekday and at the Nairobi time selected above.</p>}
          {interval === "monthly" && <div className="space-y-2">
            <label htmlFor="airtime-campaign-monthly-day" className="block text-sm">Day of month
              <select id="airtime-campaign-monthly-day" className={airtimeInputClass} value={monthlyDay} onChange={(event) => setMonthlyDay(event.target.value)}>
                <option value="">Use the start date’s day</option>
                {Array.from({ length: 31 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
              </select>
            </label>
            <p className="text-sm text-gray-600">If this day is unavailable, the send uses month end. The first occurrence is the selected monthly day on or after the start.</p>
            {firstMonthly && <p className="text-sm">First occurrence: {firstMonthly}</p>}
          </div>}
          {interval !== "once" && <>
            <label className="flex items-center gap-2 text-sm"><input id="airtime-campaign-forever" type="checkbox" checked={forever} onChange={(event) => setForever(event.target.checked)} />Repeat forever</label>
            {!forever && <label htmlFor="airtime-campaign-occurrences" className="block text-sm">Total occurrences (including the first send)
              <input id="airtime-campaign-occurrences" type="number" required min="1" step="1" className={airtimeInputClass} value={occurrences} onChange={(event) => setOccurrences(event.target.value)} />
            </label>}
          </>}
        </>}
        <AirtimeSmsFields enabled={smsEnabled} onToggle={setSmsEnabled} message={message} onMessage={setMessage} senderId={senderId} onSender={setSenderId} canSend={access.canSend} />
        <p className="text-sm text-gray-600">Funds must be available for each occurrence when it runs.</p>
      </fieldset>
      {submission.error && <p role="alert" className="text-sm text-red-600 whitespace-pre-wrap">{submission.error}</p>}
      <div className="flex justify-end gap-3">
        <button type="button" disabled={submission.pending} className="rounded-lg border px-5 py-2.5 text-sm disabled:opacity-50" onClick={closeModal}>Cancel</button>
        <button type="submit" disabled={submission.pending || !access.canSend || groups.loading || !!groups.error} className={airtimeSubmitClass}>{submission.pending ? "Submitting…" : scheduled ? "Schedule campaign" : "Send campaign now"}</button>
      </div>
    </form>}
  </AirtimeDialog>;
}
