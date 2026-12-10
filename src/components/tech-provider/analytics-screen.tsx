"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { ArrowDownLeft, ArrowUpRight, CheckCheck, CircleAlert, RefreshCw } from "lucide-react";
import { Button } from "@/components/whatsapp/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/whatsapp/ui/card";
import { Input } from "@/components/whatsapp/ui/input";
import { Label } from "@/components/whatsapp/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/whatsapp/ui/table";
import { formatHistoryTime, historyParams } from "@/lib/tech-provider/history-api";
import { useHistory } from "@/lib/tech-provider/use-history";
import { TechProviderHeader } from "./dashboard-shell";
import { HistoryError, HistoryWorkspace } from "./history-workspace";
import { TECH_PROVIDER_BASE as BASE } from "./navigation";

interface Analytics {
  inbound: number;
  outbound: number;
  statuses: Record<string, number>;
  categories: Record<string, number>;
  kinds: Record<string, number>;
  pricing_states: Record<string, number>;
  estimated_cost: Record<string, string>;
}

interface MessageCost {
  message_id: string;
  occurred_at: string;
  delivered_at?: string;
  status: string;
  pricing_category?: string;
  pricing_state: string;
  currency?: string;
  estimated_cost?: string;
}

type DateRange = { start: string; end: string };

const number = new Intl.NumberFormat();
const maxDays = 366;
const pricingLabels: Record<string, string> = {
  estimated: "Rated",
  unrated: "Billable · rate missing",
  free: "Free",
  pricing_missing: "Delivered · pricing missing",
  unconfirmed: "Awaiting delivery",
  not_delivered: "Failed or skipped",
};

function dateInput(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}

function defaultRange(campaignStart?: string): DateRange {
  const today = new Date();
  const start = new Date(today);
  start.setDate(start.getDate() - 29);
  if (!campaignStart) return { start: dateInput(start), end: dateInput(today) };

  const created = new Date(campaignStart);
  if (!Number.isFinite(created.getTime()) || created > today) return { start: dateInput(start), end: dateInput(today) };
  const earliest = new Date(today);
  earliest.setDate(earliest.getDate() - 364);
  return { start: dateInput(created > earliest ? created : earliest), end: dateInput(today) };
}

function rangeQuery(range: DateRange, campaignId?: string) {
  const start = new Date(`${range.start}T00:00:00`);
  const end = new Date(`${range.end}T00:00:00`);
  end.setDate(end.getDate() + 1);
  return historyParams({ from: start.toISOString(), to: end.toISOString(), campaign_id: campaignId });
}

function label(value: string) {
  return value.replaceAll("_", " ").replace(/^./, (first) => first.toUpperCase());
}

function money(currency: string, amount: string) {
  // Preserve the server's decimal string. Converting it to Number can lose precision.
  const [whole, fraction = ""] = amount.split(".");
  const cents = fraction.replace(/0+$/, "").padEnd(2, "0");
  return `${currency} ${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",")}.${cents}`;
}

export function AnalyticsScreen({ campaignId, campaignStart }: { campaignId?: string; campaignStart?: string }) {
  return (
    <>
      <TechProviderHeader title="Message Analytics" description="WhatsApp delivery, usage, and estimated message costs" />
      <div className="p-4 sm:p-6">
        <HistoryWorkspace>{(connectionId) => (
          <AnalyticsContent key={`${connectionId}:${campaignId ?? ""}`} connectionId={connectionId} campaignId={campaignId} campaignStart={campaignStart} />
        )}</HistoryWorkspace>
      </div>
    </>
  );
}

function AnalyticsContent({ connectionId, campaignId, campaignStart }: { connectionId: string; campaignId?: string; campaignStart?: string }) {
  const [range, setRange] = useState(() => defaultRange(campaignStart));
  const [appliedRange, setAppliedRange] = useState(range);
  const [rangeError, setRangeError] = useState("");
  const [showCosts, setShowCosts] = useState(false);
  const query = rangeQuery(appliedRange, campaignId);
  const summary = useHistory<{ data: Analytics }>(connectionId, `/analytics${query}`);
  const data = summary.data?.data;

  function applyRange(event: FormEvent) {
    event.preventDefault();
    const days = (Date.parse(range.end) - Date.parse(range.start)) / 86_400_000 + 1;
    if (!Number.isFinite(days) || days < 1 || days >= maxDays) {
      setRangeError("Choose a valid date range of up to 365 days.");
      return;
    }
    setRangeError("");
    if (range.start === appliedRange.start && range.end === appliedRange.end) summary.refresh();
    setAppliedRange(range);
  }

  function resetRange() {
    const initialRange = defaultRange(campaignStart);
    setRange(initialRange);
    setAppliedRange(initialRange);
    setRangeError("");
  }

  const delivered = (data?.statuses.delivered ?? 0) + (data?.statuses.read ?? 0);
  const attempted = (data?.outbound ?? 0) - (data?.statuses.skipped ?? 0);
  const deliveryRate = attempted ? `${Math.round(delivered * 100 / attempted)}%` : "—";
  const stats = data ? [
    { title: "Outbound attempts", value: number.format(attempted), icon: ArrowUpRight, className: "bg-blue-100 text-blue-700" },
    { title: "Inbound messages", value: number.format(data.inbound), icon: ArrowDownLeft, className: "bg-violet-100 text-violet-700" },
    { title: "Delivery rate", value: deliveryRate, detail: `${number.format(delivered)} delivered or read`, icon: CheckCheck, className: "bg-emerald-100 text-emerald-700" },
    { title: "Failed", value: number.format(data.statuses.failed ?? 0), icon: CircleAlert, className: "bg-red-100 text-red-700" },
  ] : [];

  return (
    <div className="space-y-5">
      {campaignId && (
        <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card px-4 py-2 text-sm">
          <Link href={`${BASE}/campaigns/${campaignId}`} className="font-medium text-primary hover:underline">Campaign details</Link>
          <span className="text-muted-foreground">Campaign filter applied</span>
          <Button asChild variant="ghost" size="sm" className="ml-auto"><Link href={`${BASE}/dashboard`}>View all messages</Link></Button>
        </div>
      )}
      <form onSubmit={applyRange} className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-4">
        <div className="space-y-1.5">
          <Label htmlFor="analytics-start">From</Label>
          <Input type="date" id="analytics-start" value={range.start} onChange={(event) => setRange({ ...range, start: event.target.value })} required />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="analytics-end">Through</Label>
          <Input type="date" id="analytics-end" value={range.end} onChange={(event) => setRange({ ...range, end: event.target.value })} required />
        </div>
        <Button type="submit">Apply</Button>
        <Button type="button" variant="ghost" onClick={resetRange}>Reset dates</Button>
        <Button type="button" variant="outline" onClick={summary.refresh} className="ml-auto">
          <RefreshCw className="h-4 w-4" /> Refresh
        </Button>
        {rangeError && <p role="alert" className="basis-full text-sm text-destructive">{rangeError}</p>}
      </form>

      {summary.error && <HistoryError error={summary.error} retry={summary.refresh} />}
      {!data && !summary.error && <p role="status" className="p-4 text-sm text-muted-foreground">Loading analytics…</p>}
      {data && <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map(({ title, value, detail, icon: Icon, className }) => (
            <Card key={title}>
              <CardContent className="flex items-start justify-between gap-3 py-5">
                <div>
                  <p className="text-sm text-muted-foreground">{title}</p>
                  <p className="mt-2 text-3xl font-semibold tabular-nums">{value}</p>
                  {detail && <p className="mt-1 text-xs text-muted-foreground">{detail}</p>}
                </div>
                <span className={`rounded-lg p-2.5 ${className}`}><Icon className="h-5 w-5" aria-hidden="true" /></span>
              </CardContent>
            </Card>
          ))}
        </div>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <CardTitle>Estimated message cost</CardTitle>
                <CardDescription className="mt-1">Configured rates applied to deliveries Meta marked billable.</CardDescription>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => setShowCosts(!showCosts)} aria-expanded={showCosts}>
                {showCosts ? "Hide message costs" : "View message costs"}
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {Object.keys(data.estimated_cost).length ? (
              <ul className="flex flex-wrap gap-x-6 gap-y-2 text-2xl font-semibold tabular-nums">
                {Object.entries(data.estimated_cost).sort().map(([currency, amount]) => <li key={currency}>{money(currency, amount)}</li>)}
              </ul>
            ) : <p className="text-sm text-muted-foreground">No estimated amounts for this period.</p>}
            <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(pricingLabels).map(([key, title]) => (
                <div key={key} className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-sm">
                  <dt className="text-muted-foreground">{title}</dt>
                  <dd className="font-medium tabular-nums">{number.format(data.pricing_states[key] ?? 0)}</dd>
                </div>
              ))}
            </dl>
            {showCosts && <MessageCosts key={query} connectionId={connectionId} query={query} />}
          </CardContent>
        </Card>

        <div className="grid gap-4 lg:grid-cols-3">
          <Breakdown title="Message status" counts={data.statuses} />
          <Breakdown title="Outbound pricing category" counts={data.categories} />
          <Breakdown title="Message type" counts={data.kinds} />
        </div>
      </>}
    </div>
  );
}

function Breakdown({ title, counts }: { title: string; counts: Record<string, number> }) {
  const entries = Object.entries(counts).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  return (
    <Card>
      <CardHeader><CardTitle>{title}</CardTitle></CardHeader>
      <CardContent>
        {entries.length ? <dl className="space-y-3">
          {entries.map(([key, count]) => <div key={key}>
            <div className="mb-1 flex justify-between gap-3 text-sm">
              <dt>{label(key)}</dt><dd className="font-medium tabular-nums">{number.format(count)}</dd>
            </div>
            <div aria-hidden="true" className="h-1.5 rounded-full bg-muted">
              <div className="h-full rounded-full bg-primary/75" style={{ width: `${count * 100 / total}%` }} />
            </div>
          </div>)}
        </dl> : <p className="text-sm text-muted-foreground">No messages in this period.</p>}
      </CardContent>
    </Card>
  );
}

function MessageCosts({ connectionId, query }: { connectionId: string; query: string }) {
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);
  const path = `/analytics/message-costs${query}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""}`;
  const costs = useHistory<{ data: MessageCost[]; next_cursor?: string }>(connectionId, path);
  const next = costs.data?.next_cursor;
  if (!costs.data) return costs.error ? <HistoryError error={costs.error} retry={costs.refresh} />
    : <p role="status" className="text-sm text-muted-foreground">Loading message costs…</p>;
  return (
    <section className="space-y-3 border-t pt-4" aria-label="Message cost details">
      {costs.error && <HistoryError error={costs.error} retry={costs.refresh} />}
      {costs.data.data.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Message</TableHead>
              <TableHead>Delivery status</TableHead>
              <TableHead>Pricing category</TableHead>
              <TableHead>Pricing status</TableHead>
              <TableHead className="text-right">Estimate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {costs.data.data.map((row) => <TableRow key={row.message_id}>
              <TableCell>
                <span className="block whitespace-nowrap">{formatHistoryTime(row.occurred_at)}</span>
                <span className="block font-mono text-xs text-muted-foreground" title={row.message_id}>{row.message_id.slice(0, 8)}</span>
              </TableCell>
              <TableCell>{label(row.status)}</TableCell>
              <TableCell>{row.pricing_category ? label(row.pricing_category) : "—"}</TableCell>
              <TableCell>{pricingLabels[row.pricing_state] ?? label(row.pricing_state)}</TableCell>
              <TableCell className="whitespace-nowrap text-right tabular-nums">{row.currency && row.estimated_cost ? money(row.currency, row.estimated_cost) : "—"}</TableCell>
            </TableRow>)}
          </TableBody>
        </Table>
      ) : <p className="text-sm text-muted-foreground">No outbound messages in this period.</p>}
      {(cursor || next) && <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" disabled={!cursor} onClick={() => setCursors(cursors.slice(0, -1))}>Previous</Button>
        <Button variant="outline" size="sm" disabled={!next} onClick={() => { if (next) setCursors([...cursors, next]); }}>Next</Button>
      </div>}
    </section>
  );
}
