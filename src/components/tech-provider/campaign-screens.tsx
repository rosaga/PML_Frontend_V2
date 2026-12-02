"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowLeft, Plus } from "lucide-react";
import { Button } from "@/components/whatsapp/ui/button";
import { Badge } from "@/components/whatsapp/ui/badge";
import { Card, CardContent } from "@/components/whatsapp/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/whatsapp/ui/dialog";
import { useHistory } from "@/lib/tech-provider/use-history";
import { historyParams, postHistory } from "@/lib/tech-provider/history-api";
import { audienceLabels, campaignTime, type Campaign, type CampaignPage, type CampaignRecipient } from "@/lib/tech-provider/campaigns";
import { TechProviderHeader } from "./dashboard-shell";
import { HistoryError, HistoryWorkspace } from "./history-workspace";
import { TECH_PROVIDER_BASE as BASE } from "./navigation";

export function CampaignsScreen() {
  return <>
    <TechProviderHeader title="Campaigns" description="Track scheduled and bulk WhatsApp sends" />
    <div className="p-4 sm:p-6">
      <HistoryWorkspace>{(connectionId) => <CampaignList key={connectionId} connectionId={connectionId} />}</HistoryWorkspace>
    </div>
  </>;
}

function CampaignList({ connectionId }: { connectionId: string }) {
  const [offset, setOffset] = useState(0);
  const list = useHistory<CampaignPage<Campaign>>(connectionId, `/campaigns${historyParams({ offset: String(offset) })}`, 10000);
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button asChild variant="outline"><Link href={`${BASE}/send?tab=bulk`}>Send Bulk</Link></Button>
      <Button asChild><Link href={`${BASE}/send?tab=campaigns`}><Plus size={16} /> Create Campaign</Link></Button>
    </div>
    {list.error && <HistoryError error={list.error} retry={list.refresh} />}
    {!list.data && !list.error && <p role="status" className="p-4 text-sm text-muted-foreground">Loading campaigns…</p>}
    {list.data?.data.length === 0 && <p className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">No campaigns yet.</p>}
    {!!list.data?.data.length && <div className="overflow-x-auto rounded-xl border bg-card">
      <table className="w-full text-left text-sm">
        <TableHead cells={["Campaign", "Audience", "Status", "Recipients", "Delivered or read", "Scheduled"]} />
        <tbody className="divide-y">
          {list.data.data.map((row) => <tr key={row.id}>
            <td className="px-4 py-3"><Link href={`${BASE}/campaigns/${row.id}`} className="font-medium text-primary hover:underline">{row.name}</Link><p className="text-xs text-muted-foreground">{row.template_name}</p></td>
            <td className="px-4 py-3">{row.group_name || audienceLabels[row.source]}</td>
            <td className="px-4 py-3"><Status value={row.status} /></td>
            <td className="px-4 py-3">{row.total}</td>
            <td className="px-4 py-3">{(row.counts.delivered || 0) + (row.counts.read || 0)}</td>
            <td className="whitespace-nowrap px-4 py-3">{campaignTime(row.scheduled_at)}</td>
          </tr>)}
        </tbody>
      </table>
    </div>}
    <OffsetPager offset={offset} step={20} next={list.data?.next_offset} update={setOffset} />
  </div>;
}

export function CampaignDetailsScreen({ id }: { id: string }) {
  return <>
    <TechProviderHeader title="Campaign details" description="Review delivery and recipient outcomes" />
    <div className="space-y-4 p-4 sm:p-6">
      <Button asChild variant="outline"><Link href={`${BASE}/campaigns`}><ArrowLeft size={16} /> Back to campaigns</Link></Button>
      <HistoryWorkspace>{(connectionId) => <CampaignDetail key={`${connectionId}:${id}`} connectionId={connectionId} id={id} />}</HistoryWorkspace>
    </div>
  </>;
}

function CampaignDetail({ connectionId, id }: { connectionId: string; id: string }) {
  const encodedId = encodeURIComponent(id);
  const path = `/campaigns/${encodedId}`;
  const detail = useHistory<{ data: Campaign }>(connectionId, path, 8000);
  const [offset, setOffset] = useState(0);
  const rows = useHistory<CampaignPage<CampaignRecipient>>(connectionId, `${path}/recipients?offset=${offset}`, 8000);
  const [dialog, setDialog] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [cancelError, setCancelError] = useState("");
  const campaign = detail.data?.data;
  const cancel = async () => {
    if (canceling) return;
    setCanceling(true); setCancelError("");
    try {
      await postHistory<void>(connectionId, `${path}/cancel`, {}, AbortSignal.timeout(25000));
      setDialog(false);
      detail.refresh();
      rows.refresh();
    } catch (reason) {
      setCancelError(reason instanceof Error ? reason.message : "Could not cancel this campaign.");
    } finally {
      setCanceling(false);
    }
  };
  if (!campaign) return detail.error ? <HistoryError error={detail.error} retry={detail.refresh} />
    : <p role="status" className="p-4 text-sm text-muted-foreground">Loading campaign…</p>;
  const counts = [
    ["Queued", campaign.counts.queued || 0], ["Sending", campaign.counts.sending || 0],
    ["Accepted", campaign.counts.accepted || 0], ["Sent", campaign.counts.sent || 0], ["Delivered", campaign.counts.delivered || 0],
    ["Read", campaign.counts.read || 0], ["Failed", campaign.counts.failed || 0], ["Skipped", campaign.counts.skipped || 0],
    ["Unknown", campaign.counts.unknown || 0], ["Canceled", campaign.counts.canceled || 0],
  ] as const;
  return <div className="space-y-5">
    {detail.error && <HistoryError error={detail.error} retry={detail.refresh} />}
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0"><div className="flex items-center gap-3"><h2 className="break-words text-xl font-semibold">{campaign.name}</h2><Status value={campaign.status} /></div>
        <p className="text-sm text-muted-foreground">{campaign.total} recipients · {campaign.group_name || audienceLabels[campaign.source]}</p></div>
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><Link href={`${BASE}/messages?campaign_id=${encodedId}`}>Message Reports</Link></Button>
        <Button asChild variant="outline"><Link href={`${BASE}/dashboard${historyParams({ campaign_id: id, campaign_start: campaign.created_at })}`}>Analytics &amp; costs</Link></Button>
        {!!campaign.counts.queued && <Button variant="destructive" onClick={() => { setCancelError(""); setDialog(true); }}>Cancel queued sends</Button>}
      </div>
    </div>
    <Card><CardContent className="grid gap-4 pt-5 text-sm sm:grid-cols-2 xl:grid-cols-4">
      <div><p className="text-muted-foreground">Template</p><p className="break-words font-medium">{campaign.template_name} ({campaign.template_language})</p></div>
      <div><p className="text-muted-foreground">Scheduled start</p><p className="font-medium">{campaignTime(campaign.scheduled_at)}</p></div>
      <div><p className="text-muted-foreground">Daily batch size</p><p className="font-medium">{campaign.batch_size || "One batch"}</p></div>
      <div><p className="text-muted-foreground">Consent reference</p><p className="break-words font-medium">{campaign.consent_reference || "—"}</p></div>
    </CardContent></Card>
    <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5 xl:grid-cols-10">
      {counts.map(([label, value]) => <div key={label} className="rounded-lg border bg-card p-3">
        <dt className="text-xs text-muted-foreground">{label}</dt><dd className="text-xl font-semibold">{value}</dd>
      </div>)}
    </dl>
    <section className="space-y-3">
      <h3 className="font-semibold">Recipients</h3>
      {rows.error && <HistoryError error={rows.error} retry={rows.refresh} />}
      {!rows.data && !rows.error && <p role="status" className="text-sm text-muted-foreground">Loading recipients…</p>}
      {!!rows.data?.data.length && <div className="overflow-x-auto rounded-xl border bg-card">
        <table className="w-full text-left text-sm">
          <TableHead cells={["Recipient", "Scheduled", "Status", "Details"]} />
          <tbody className="divide-y">
            {rows.data.data.map((row) => <tr key={row.position}>
              <td className="px-4 py-3 font-medium">{row.phone}</td>
              <td className="whitespace-nowrap px-4 py-3">{campaignTime(row.scheduled_at)}</td>
              <td className="px-4 py-3"><Status value={row.status} /></td>
              <td className="max-w-md break-words px-4 py-3">{row.error_description || (row.error_code === "RECIPIENT_OPTED_OUT" ? "Recipient opted out" : row.error_code) || "—"}</td>
            </tr>)}
          </tbody>
        </table>
      </div>}
      <OffsetPager offset={offset} step={50} next={rows.data?.next_offset} update={setOffset} />
    </section>
    <Dialog open={dialog} onOpenChange={(open) => { if (!canceling) setDialog(open); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Cancel queued sends?</DialogTitle><DialogDescription>Recipients still in the queue will be canceled. Sends already in progress will continue.</DialogDescription></DialogHeader>
        {cancelError && <HistoryError error={cancelError} />}
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" disabled={canceling} onClick={() => setDialog(false)}>Keep campaign</Button>
          <Button variant="destructive" disabled={canceling} onClick={() => void cancel()}>{canceling ? "Canceling…" : "Cancel queued sends"}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}

function Status({ value }: { value: string }) {
  return <Badge variant={value === "failed" ? "destructive" : "outline"} className="capitalize">{value}</Badge>;
}

function TableHead({ cells }: { cells: string[] }) {
  return <thead className="border-b bg-muted/40 text-muted-foreground">
    <tr>{cells.map((label) => <th key={label} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{label}</th>)}</tr>
  </thead>;
}

function OffsetPager({ offset, step, next, update }: { offset: number; step: number; next?: number; update: (value: number) => void }) {
  if (!offset && next === undefined) return null;
  return <div className="flex justify-end gap-2">
    <Button variant="outline" size="sm" disabled={!offset} onClick={() => update(Math.max(0, offset - step))}>Previous</Button>
    <Button variant="outline" size="sm" disabled={next === undefined} onClick={() => { if (next !== undefined) update(next); }}>Next</Button>
  </div>;
}
