"use client";

import { useState, type FormEvent } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/whatsapp/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/whatsapp/ui/dialog";
import { Input } from "@/components/whatsapp/ui/input";
import { formatHistoryTime, historyParams, messageText, type HistoryMessage, type MessagePage } from "@/lib/tech-provider/history-api";
import { useHistory } from "@/lib/tech-provider/use-history";
import { TechProviderHeader } from "./dashboard-shell";
import { Field } from "./preview-ui";
import { HistoryDownload, HistoryError, HistoryWorkspace, MessageAttachment } from "./history-workspace";

const emptyFilters = { search: "", recipient: "", from: "", to: "", direction: "", status: "", campaign_id: "" };
const statusOptions = ["received", "pending", "accepted", "sent", "delivered", "read", "failed", "skipped", "unknown"];
const selectStyle = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

export function MessageReports({ campaignId = "" }: { campaignId?: string }) {
  return <>
    <TechProviderHeader title="Message Reports" description="View sent and received messages and check delivery outcomes" />
    <div className="p-4 sm:p-6">
      <HistoryWorkspace>{(connectionId) => <Reports key={connectionId} connectionId={connectionId} campaignId={campaignId} />}</HistoryWorkspace>
    </div>
  </>;
}

function Reports({ connectionId, campaignId }: { connectionId: string; campaignId: string }) {
  const initialFilters = { ...emptyFilters, campaign_id: campaignId };
  const [draft, setDraft] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [cursors, setCursors] = useState<string[]>([]);
  const [filterError, setFilterError] = useState("");
  const [selected, setSelected] = useState("");
  const result = useHistory<MessagePage>(connectionId, `/messages${historyParams({ ...filters, cursor: cursors.at(-1) })}`);
  const patch = (key: keyof typeof draft, value: string) => setDraft((current) => ({ ...current, [key]: value }));

  const apply = (event: FormEvent) => {
    event.preventDefault();
    if (draft.from && draft.to && draft.from > draft.to) {
      setFilterError("The end date must be on or after the start date.");
      return;
    }
    const campaign = draft.campaign_id.trim().toLowerCase();
    if (campaign && !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(campaign)) {
      setFilterError("Enter a valid campaign ID.");
      return;
    }
    setFilterError("");
    const from = draft.from ? new Date(`${draft.from}T00:00:00`).toISOString() : "";
    const toDay = draft.to ? new Date(`${draft.to}T00:00:00`) : null;
    if (toDay) toDay.setDate(toDay.getDate() + 1);
    setFilters({ ...draft, campaign_id: campaign, search: draft.search.trim(), recipient: draft.recipient.trim(), from, to: toDay?.toISOString() || "" });
    setCursors([]);
  };
  const clear = () => { setDraft(emptyFilters); setFilters(emptyFilters); setCursors([]); setFilterError(""); };

  return <div className="space-y-5">
    <form onSubmit={apply} className="space-y-4 rounded-xl border bg-card p-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Field label="Search"><Input aria-label="Search messages" value={draft.search} maxLength={160} onChange={(event) => patch("search", event.target.value)} placeholder="Content or template" /></Field>
        <Field label="Recipient or sender"><Input aria-label="Recipient or sender" value={draft.recipient} maxLength={128} onChange={(event) => patch("recipient", event.target.value)} placeholder="WhatsApp number" /></Field>
        <Field label="Direction"><select aria-label="Direction" value={draft.direction} onChange={(event) => patch("direction", event.target.value)} className={selectStyle}><option value="">All directions</option><option value="inbound">Inbound</option><option value="outbound">Outbound</option></select></Field>
        <Field label="Status"><select aria-label="Status" value={draft.status} onChange={(event) => patch("status", event.target.value)} className={selectStyle}><option value="">All statuses</option>{statusOptions.map((status) => <option key={status} value={status}>{status[0].toUpperCase() + status.slice(1)}</option>)}</select></Field>
        <Field label="From date"><Input aria-label="From date" type="date" value={draft.from} onChange={(event) => patch("from", event.target.value)} /></Field>
        <Field label="Through date"><Input aria-label="Through date" type="date" value={draft.to} onChange={(event) => patch("to", event.target.value)} /></Field>
        <Field label="Campaign ID"><Input aria-label="Campaign ID" value={draft.campaign_id} maxLength={36} onChange={(event) => patch("campaign_id", event.target.value)} /></Field>
        <div className="flex flex-wrap items-end gap-2">
          <Button type="submit">Apply filters</Button><Button type="button" variant="ghost" onClick={clear}>Clear</Button>
        </div>
      </div>
      {filterError && <p role="alert" className="text-sm text-destructive">{filterError}</p>}
    </form>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <h2 className="pt-1 font-semibold">Messages</h2>
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={result.refresh}>Refresh</Button>
        <HistoryDownload connectionId={connectionId} path={`/messages/export${historyParams(filters)}`} filename="whatsapp-message-report.csv"><Download size={15} /> Export CSV</HistoryDownload>
      </div>
    </div>
    {result.error && <HistoryError error={result.error} retry={result.refresh} />}
    {!result.data && !result.error && <p role="status" className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Loading messages…</p>}
    {result.data?.data.length === 0 && <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">No messages match these filters.</p>}
    {!!result.data?.data.length && <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-left text-sm">
        <thead className="border-b bg-muted/40 text-muted-foreground">
          <tr>{["Number / ID", "Direction", "Type", "Message", "Status", "Date", "Details"].map((column) => <th key={column} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{column}</th>)}</tr>
        </thead>
        <tbody className="divide-y">
          {result.data.data.map((message) => <tr key={message.id}>
            <td className="max-w-44 break-words px-4 py-3 font-medium">{message.peer_id}</td>
            <td className="px-4 py-3 capitalize">{message.direction}</td>
            <td className="px-4 py-3 capitalize">{message.kind}</td>
            <td className="max-w-64 truncate px-4 py-3">{messageText(message)}</td>
            <td className="px-4 py-3 capitalize">{message.status}</td>
            <td className="whitespace-nowrap px-4 py-3"><time dateTime={message.occurred_at}>{formatHistoryTime(message.occurred_at)}</time></td>
            <td className="px-4 py-3"><Button type="button" variant="outline" size="sm" onClick={() => setSelected(message.id)} aria-label={`View message to or from ${message.peer_id}`}>View</Button></td>
          </tr>)}
        </tbody>
      </table>
    </div>}
    {(cursors.length > 0 || result.data?.next_cursor) && <div className="flex justify-end gap-2">
      <Button type="button" variant="outline" size="sm" disabled={!cursors.length} onClick={() => setCursors((current) => current.slice(0, -1))}>Previous</Button>
      <Button type="button" variant="outline" size="sm" disabled={!result.data?.next_cursor} onClick={() => {
        const next = result.data?.next_cursor;
        if (next) setCursors((current) => [...current, next]);
      }}>Next</Button>
    </div>}
    <Dialog open={Boolean(selected)} onOpenChange={(open) => { if (!open) setSelected(""); }}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Message details</DialogTitle><DialogDescription>Content and delivery history</DialogDescription></DialogHeader>
        {selected && <ReportDetails key={selected} connectionId={connectionId} id={selected} />}
      </DialogContent>
    </Dialog>
  </div>;
}

function ReportDetails({ connectionId, id }: { connectionId: string; id: string }) {
  const result = useHistory<{ data: HistoryMessage }>(connectionId, `/messages/${id}`);
  if (result.error) return <HistoryError error={result.error} retry={result.refresh} />;
  const message = result.data?.data;
  if (!message) return <p role="status" className="text-sm">Loading message…</p>;
  const times = [
    ["Occurred", message.occurred_at], ["Recorded", message.created_at], ["Accepted", message.accepted_at],
    ["Sent", message.sent_at], ["Delivered", message.delivered_at], ["Read", message.read_at], ["Failed", message.failed_at],
  ];
  return <div className="space-y-4 text-sm">
    <p className="whitespace-pre-wrap break-words rounded-lg border bg-muted/30 p-3">{messageText(message)}</p>
    <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-2">
      <dt>Number / ID</dt><dd className="break-all">{message.peer_id}</dd>
      <dt>Status</dt><dd className="capitalize">{message.status}</dd>
      {message.provider_id && <><dt>Meta message ID</dt><dd className="break-all">{message.provider_id}</dd></>}
      {message.campaign_id && <><dt>Campaign</dt><dd className="break-all">{message.campaign_id}</dd></>}
      {times.map(([label, value]) => value && <div key={label} className="contents"><dt>{label}</dt><dd><time dateTime={value}>{formatHistoryTime(value)}</time></dd></div>)}
      {message.error_code && <><dt>Failure code</dt><dd className="break-all">{message.error_code}</dd></>}
      {message.error_description && <><dt>Failure reason</dt><dd className="break-words text-destructive">{message.error_description}</dd></>}
    </dl>
    <MessageAttachment connectionId={connectionId} message={message} />
  </div>;
}
