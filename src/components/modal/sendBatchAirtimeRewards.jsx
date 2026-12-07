"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { sendCsvAirtimeRewards } from "@/app/api/actions/airtimeReward/airtimeBulk";
import { useActiveOrganization } from "@/lib/airtime/useOrganizationQuery";
import { getActiveOrganizationId } from "@/lib/airtime/organization";
import { useAirtimeAccess } from "@/lib/airtime/useAirtimeAccess";
import { useAirtimeSubmission } from "@/lib/airtime/useAirtimeSubmission";
import { AIRTIME_CSV_TEMPLATE, AIRTIME_SINGLE_CSV_TEMPLATE, formatKes, parseAirtimeCsv, previewAirtimeCsv } from "@/lib/airtime/csv";
import { AirtimeDialog, AirtimeAccessNotice, AirtimeSmsFields, airtimeInputClass, airtimeSubmitClass } from "@/components/airtime-rewards/airtimeFormParts";

const CSV_CHECKER_URL = process.env.NEXT_PUBLIC_CSV_CHECKER_URL || "https://csv-checker.netlify.app/";
const CSV_CHECKER_ORIGIN = new URL(CSV_CHECKER_URL).origin;
const rewardRadioClass = "h-4 w-4 shrink-0 appearance-none rounded-full border-2 border-gray-300 bg-white checked:border-orange-500 checked:bg-orange-500 checked:shadow-[inset_0_0_0_3px_white] focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-2";

export default function SendAirtimeBatchRewardsModal(props) {
  const orgId = useActiveOrganization();
  return <BatchForm key={orgId || "none"} {...props} orgId={orgId} />;
}

function BatchForm({ orgId, closeModal }) {
  const access = useAirtimeAccess();
  const submission = useAirtimeSubmission(orgId);
  const [upload, setUpload] = useState({ file: null, parsed: null, loading: false, error: "" });
  const [rewardType, setRewardType] = useState("single");
  const [sharedAmount, setSharedAmount] = useState("");
  const [message, setMessage] = useState("");
  const [senderId, setSenderId] = useState("");
  const readSequence = useRef(0);
  useEffect(() => () => { ++readSequence.current; }, []);

  const readFile = useCallback(async (file) => {
    const sequence = ++readSequence.current;
    setUpload({ file, parsed: null, loading: !!file, error: "" });
    if (!file) return;
    const current = () => sequence === readSequence.current && getActiveOrganizationId() === orgId;
    try {
      const parsed = parseAirtimeCsv(await file.text());
      if (current()) setUpload({ file, parsed, loading: false, error: "" });
    } catch (error) {
      if (current()) setUpload({ file, parsed: null, loading: false, error: error.message || "Unable to read the CSV file. Choose it again." });
    }
  }, [orgId]);

  const chooseFile = (event) => readFile(event.target.files?.[0] || null);

  let preview = null, previewError = "";
  if (upload.parsed) {
    try { preview = previewAirtimeCsv(upload.parsed, sharedAmount, rewardType); }
    catch (error) { previewError = error.message; }
  }

  const send = (event) => {
    event.preventDefault();
    if (!access.canSend) return;
    return submission.submit(() => {
      if (!upload.file || !preview || upload.loading) throw new Error(upload.error || previewError || "Select and review a valid CSV file first.");
      return sendCsvAirtimeRewards({ org_id: orgId, contacts: upload.file, rewardType, sharedAmount: rewardType === "single" ? sharedAmount : "", message: senderId ? message : "", senderId });
    }, "Processing started. Rewards continue in the background; check dispatch history for individual delivery results.");
  };

  const template = rewardType === "single" ? AIRTIME_SINGLE_CSV_TEMPLATE : AIRTIME_CSV_TEMPLATE;
  const downloadTemplate = <a className="inline-flex items-center justify-center rounded-lg border-[1.5px] border-orange-400 px-4 py-1.5 text-sm font-normal text-orange-500 hover:bg-orange-50" download={`airtime_${rewardType}_reward_template.csv`} href={`data:text/csv;charset=utf-8,${encodeURIComponent(template)}`}>Download CSV Template</a>;

  return <AirtimeDialog title="Send Batch Airtime" titleId="airtime-csv-title" titleAction={downloadTemplate} maxWidth="sm" closeModal={closeModal} pending={submission.pending}>
    {submission.success ? <div className="space-y-4"><p role="status" className="text-green-700">{submission.success}</p><button className={airtimeSubmitClass} onClick={closeModal}>Done</button></div> : <form onSubmit={send} className="space-y-4">
      {!access.loading && <AirtimeAccessNotice access={access} />}
      <fieldset disabled={submission.pending || !access.canSend} className="space-y-4">
        <div role="radiogroup" aria-label="Reward type" className="flex flex-wrap items-center gap-6 text-sm">
          <label className="inline-flex cursor-pointer items-center gap-2"><input id="airtime-csv-single" type="radio" name="airtime-reward-type" value="single" checked={rewardType === "single"} onChange={() => setRewardType("single")} className={rewardRadioClass} />Single reward</label>
          <span className="inline-flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2"><input id="airtime-csv-dynamic" type="radio" name="airtime-reward-type" value="dynamic" checked={rewardType === "dynamic"} onChange={() => setRewardType("dynamic")} className={rewardRadioClass} />Dynamic</label>
            <span className="group relative inline-flex">
              <button type="button" aria-label="About dynamic rewards" aria-describedby="airtime-csv-dynamic-help" className="rounded-full text-gray-400 hover:text-orange-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-300">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path strokeLinecap="round" d="M12 11v6" /><circle cx="12" cy="7" r="1" fill="currentColor" stroke="none" /></svg>
              </button>
              <span id="airtime-csv-dynamic-help" role="tooltip" className="pointer-events-none invisible absolute left-1/2 top-full z-10 mt-2 w-64 -translate-x-1/2 rounded-md bg-gray-800 px-3 py-2 text-xs font-normal text-white opacity-0 shadow-lg transition-opacity group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100">Set each recipient’s KES amount in the CSV amount column.</span>
            </span>
          </span>
        </div>
        {rewardType === "single" ? <label htmlFor="airtime-csv-shared-amount" className="block text-sm font-medium">Airtime Amount
          <select id="airtime-csv-shared-amount" required className={`${airtimeInputClass} mt-2`} value={sharedAmount} onChange={(event) => setSharedAmount(event.target.value)}>
            <option value="">Select airtime amount</option>
            {[20, 50, 100, 250, 500, 1000].map((amount) => <option key={amount} value={amount}>{amount}</option>)}
          </select>
        </label> : null}
        <label htmlFor="airtime-csv-file" className="block text-sm font-medium">Choose File
          <input id="airtime-csv-file" type="file" accept=".csv,text/csv" required className={`${airtimeInputClass} mt-2`} onChange={chooseFile} />
        </label>
        <AirtimeCsvChecker file={upload.file} onFile={readFile} orgId={orgId} disabled={submission.pending || !access.canSend || upload.loading} />
        <AirtimeSmsFields enabled showToggle={false} message={message} onMessage={setMessage} senderId={senderId} onSender={setSenderId} canSend={access.canSend} />
        {upload.loading && <p role="status">Reading and validating CSV…</p>}
        {upload.error && <p role="alert" className="text-sm text-red-600">{upload.error}</p>}
        {previewError && <p role="alert" className="text-sm text-red-600">{previewError}</p>}
        {preview && <div className="space-y-3 rounded-lg border border-gray-200 p-3">
          <p className="text-sm font-medium" role="status">{preview.recipientCount} recipients (rows) · Total KES {formatKes(preview.totalCents)}</p>
          <p className="text-sm">{preview.duplicateCount} duplicate rows across {preview.duplicates.length} repeated phone numbers. Every row is a separate reward, including duplicates.</p>
          {preview.duplicates.length > 0 && <details className="text-sm"><summary className="cursor-pointer">View duplicate numbers</summary><ul className="mt-2 max-h-32 overflow-y-auto">{preview.duplicates.map((item) => <li key={item.msisdn}>{item.msisdn}: {item.count} rewards</li>)}</ul></details>}
          <div className="max-h-64 overflow-auto">
            <table className="w-full text-left text-sm">
              <caption className="mb-2 text-left text-gray-600">Preview of {Math.min(preview.rows.length, 20)} of {preview.recipientCount} rows</caption>
              <thead className="bg-gray-100"><tr><th scope="col" className="p-2">CSV row</th><th scope="col" className="p-2">Phone number</th><th scope="col" className="p-2">KES amount</th></tr></thead>
              <tbody>{preview.rows.slice(0, 20).map((row) => <tr key={row.rowNumber} className="border-b"><td className="p-2">{row.rowNumber}</td><td className="p-2">{row.msisdn}</td><td className="p-2">{formatKes(row.cents)}</td></tr>)}</tbody>
            </table>
          </div>
        </div>}
      </fieldset>
      {submission.error && <p role="alert" className="text-sm text-red-600 whitespace-pre-wrap">{submission.error}</p>}
      <div className="flex gap-2">
        <button type="button" disabled={submission.pending} className="flex-1 rounded-lg bg-gray-700 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50" onClick={closeModal}>Cancel</button>
        <button type="submit" disabled={submission.pending || !access.canSend || upload.loading || !preview} className={`${airtimeSubmitClass} flex-1`}>{submission.pending ? "Submitting…" : "Submit"}</button>
      </div>
    </form>}
  </AirtimeDialog>;
}

export function AirtimeCsvChecker({ file, onFile, orgId, disabled }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const iframe = useRef(null);
  const initialize = () => iframe.current?.contentWindow?.postMessage({ type: "CSV_PARENT_INIT", parentOrigin: window.location.origin }, CSV_CHECKER_ORIGIN);

  useEffect(() => {
    if (!open || !file) return;
    let active = true, sent = false;
    const current = () => active && getActiveOrganizationId() === orgId;
    const timeout = window.setTimeout(() => {
      if (current()) { setStatus(""); setError("CSV Checker did not respond. Close it and try again."); }
    }, 12000);
    const receive = async (event) => {
      if (!current() || event.origin !== CSV_CHECKER_ORIGIN || !iframe.current?.contentWindow || event.source !== iframe.current.contentWindow) return;
      try {
        if (event.data?.type === "CSV_CHECKER_READY" && !sent) {
          sent = true;
          window.clearTimeout(timeout);
          setError("");
          setStatus("Sending file to checker…");
          const buffer = await file.arrayBuffer();
          if (!current()) return;
          event.source.postMessage({ type: "CSV_FILE_BUFFER", name: file.name, mime: "text/csv", buffer, parentOrigin: window.location.origin }, CSV_CHECKER_ORIGIN, [buffer]);
          setStatus("");
        } else if (event.data?.type === "CSV_CHECKER_FINISH" && event.data.buffer) {
          window.clearTimeout(timeout);
          const name = String(event.data.name || file.name || "contacts.cleaned.csv");
          setOpen(false);
          await onFile(new File([event.data.buffer], name.toLowerCase().endsWith(".csv") ? name : `${name}.csv`, { type: "text/csv" }));
        }
      } catch {
        if (current()) { setStatus(""); setError("Unable to exchange the CSV file with the checker. Close it and try again."); }
      }
    };
    window.addEventListener("message", receive);
    return () => { active = false; window.clearTimeout(timeout); window.removeEventListener("message", receive); };
  }, [open, file, onFile, orgId]);

  return <div className="flex flex-wrap items-center justify-between gap-2">
    <p className="text-xs text-gray-500">You can validate &amp; clean your CSV before sending.</p>
    <button type="button" disabled={disabled || !file} onClick={() => { setError(""); setStatus("Loading CSV Checker…"); setOpen(true); }} className="inline-flex items-center gap-2 text-sm font-medium text-orange-500 disabled:cursor-not-allowed disabled:text-gray-300">
      <span className="underline underline-offset-4">Proceed to CSV Checker</span>
      <span className="rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[10px] font-semibold text-orange-600">BETA</span>
      <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M11 3a1 1 0 100 2h2.586l-6.293 6.293a1 1 0 101.414 1.414L15 6.414V9a1 1 0 102 0V4a1 1 0 00-1-1h-5z" /><path d="M5 5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2v-3a1 1 0 10-2 0v3H5V7h3a1 1 0 100-2H5z" /></svg>
    </button>
    {open && <AirtimeDialog title="CSV Checker" titleId="airtime-csv-checker-title" maxWidth="lg" closeModal={() => setOpen(false)} titleAction={<button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-orange-400 px-4 py-1 text-sm text-orange-500">Close</button>}>
      {status && <p role="status" className="mb-2 text-sm">{status}</p>}
      {error && <p role="alert" className="mb-2 text-sm text-red-600">{error}</p>}
      <iframe ref={iframe} src={CSV_CHECKER_URL} title="CSV Checker" onLoad={initialize} className="h-[75vh] w-full border-0" />
    </AirtimeDialog>}
  </div>;
}
