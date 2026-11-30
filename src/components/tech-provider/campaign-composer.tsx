"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button } from "@/components/whatsapp/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/whatsapp/ui/card";
import { Input } from "@/components/whatsapp/ui/input";
import { Textarea } from "@/components/whatsapp/ui/textarea";
import { historyParams, HistoryAPIError, postHistory } from "@/lib/tech-provider/history-api";
import { useHistory } from "@/lib/tech-provider/use-history";
import { buildMessagePayload, emptyMessageDraft, templateKey, templateRequirements, validateMessageDraft } from "@/lib/tech-provider/message-draft";
import { uploadMessageAsset } from "@/lib/tech-provider/messages-api";
import type { TechProviderTemplate, TemplatePaging } from "@/lib/tech-provider/templates-api";
import { audienceLabels, campaignSubmissionId, type Audience, type AudiencePreview, type CampaignGroup, type CampaignSubmission } from "@/lib/tech-provider/campaigns";
import { HistoryError, HistoryWorkspace } from "./history-workspace";
import { TECH_PROVIDER_BASE as BASE } from "./navigation";
import { Field } from "./preview-ui";

const selectClass = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

export function CampaignComposer({ bulk = false }: { bulk?: boolean }) {
  return <HistoryWorkspace>{(connectionId) => <Composer key={connectionId} connectionId={connectionId} bulk={bulk} />}</HistoryWorkspace>;
}

function Composer({ connectionId, bulk }: { connectionId: string; bulk: boolean }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [source, setSource] = useState<AudiencePreview["source"]>(bulk ? "numbers" : "group");
  const [numbers, setNumbers] = useState("");
  const [csv, setCSV] = useState<File | null>(null);
  const [group, setGroup] = useState<CampaignGroup | null>(null);
  const [template, setTemplate] = useState<TechProviderTemplate | null>(null);
  const [draft, setDraft] = useState(() => ({ ...emptyMessageDraft(), kind: "template" as const }));
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentURL, setAttachmentURL] = useState("");
  const [consentReference, setConsentReference] = useState("");
  const [schedule, setSchedule] = useState("");
  const [batchSize, setBatchSize] = useState("");
  const [preview, setPreview] = useState<{ audience: Audience; data: AudiencePreview } | null>(null);
  const [pending, setPending] = useState<{ request: CampaignSubmission; storageKey: string } | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const lock = useRef(false);

  const changeAudience = (mode: AudiencePreview["source"]) => {
    setSource(mode);
    setPreview(null);
    setError("");
  };

  const previewAudience = async () => {
    if (lock.current) return;
    lock.current = true;
    setBusy("preview"); setError(""); setPreview(null);
    try {
      let audience: Audience;
      if (source === "csv") {
        if (!csv || csv.size > 256 * 1024) throw new Error("Choose a CSV no larger than 256 KiB.");
        audience = { csv: await csv.text() };
      } else if (source === "group") {
        if (!group) throw new Error("Choose a shared group.");
        audience = { group_id: group.id };
      } else {
        if (!numbers.trim()) throw new Error("Enter at least one phone number.");
        audience = { numbers };
      }
      const response = await postHistory<{ data: AudiencePreview }>(connectionId, "/campaigns/audience-preview", audience, AbortSignal.timeout(30000));
      setPreview({ audience, data: response.data });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Audience preview failed.");
    } finally {
      lock.current = false; setBusy("");
    }
  };

  const submit = async () => {
    if (lock.current || (!pending && !preview?.data.eligible_count)) return;
    lock.current = true;
    setBusy("submit"); setError("");
    let attempt = pending;
    let submitting = false;
    try {
      if (!attempt && preview) {
        if (!name.trim() || !consentReference.trim()) throw new Error("Enter a campaign name and the source of recipient consent.");
        const batch = !bulk && batchSize ? Number(batchSize) : 0;
        if (!Number.isInteger(batch) || batch < 0 || batch > 1000) throw new Error("Enter a daily batch size from 1 to 1,000, or leave it blank.");
        const scheduled = !bulk && schedule ? new Date(schedule + ":00+03:00") : undefined;
        if (scheduled && (!Number.isFinite(scheduled.getTime()) || scheduled <= new Date())) throw new Error("Choose a future time in East Africa Time.");
        const templateDraft = { ...draft, to: preview.data.sample_recipients[0] };
        validateMessageDraft(templateDraft, template, attachment);
        let media = attachmentURL;
        if (attachment && !media) {
          media = (await uploadMessageAsset(connectionId, attachment, AbortSignal.timeout(60000))).secure_url;
          setAttachmentURL(media);
        }
        const payload = buildMessagePayload(templateDraft, template, attachment, media || undefined);
        if (!payload.template) throw new Error("Choose an approved template.");
        const data: Omit<CampaignSubmission, "submission_id"> = {
          name: name.trim(), audience: preview.audience, preview_hash: preview.data.hash,
          template: payload.template, consent_reference: consentReference.trim(),
          ...(scheduled && { scheduled_at: scheduled.toISOString() }),
          ...(batch > 0 && { batch_size: batch }),
        };
        const submission = await campaignSubmissionId(connectionId, data);
        attempt = { request: { ...data, submission_id: submission.id }, storageKey: submission.key };
        setPending(attempt);
      }
      if (!attempt) return;
      submitting = true;
      const { data } = await postHistory<{ data: { id: string } }>(connectionId, "/campaigns", attempt.request, AbortSignal.timeout(35000));
      sessionStorage.removeItem(attempt.storageKey);
      router.push(`${BASE}/campaigns/${data.id}`);
    } catch (reason) {
      const definite = reason instanceof HistoryAPIError && reason.status >= 400 && reason.status < 500;
      if (attempt && definite) {
        sessionStorage.removeItem(attempt.storageKey);
        setPending(null);
        if (reason.code === "CAMPAIGN_AUDIENCE_CHANGED") setPreview(null);
      }
      setError(submitting && !definite
        ? "The confirmation response was lost or unavailable. Check Campaigns or retry this same submission."
        : reason instanceof Error ? reason.message : "Could not create campaign.");
    } finally {
      lock.current = false; setBusy("");
    }
  };

  const requirements = templateRequirements(template);
  const native = draft.advanced || requirements.requiresAdvanced;
  const selectTemplate = (selected: TechProviderTemplate) => {
    setTemplate(selected);
    setDraft({ ...emptyMessageDraft(), kind: "template" });
    setAttachment(null);
    setAttachmentURL("");
  };
  const fileMedia = requirements.mediaKind && !native && draft.mediaSource === "file";

  return <div className="max-w-3xl space-y-5">
    <Card>
      <CardHeader><CardTitle>{bulk ? "Send Bulk" : "Create campaign"}</CardTitle></CardHeader>
      <CardContent>
        <fieldset disabled={Boolean(busy || pending)} className="min-w-0 space-y-4">
          <Field label="Campaign name"><Input aria-label="Campaign name" value={name} maxLength={160} onChange={(event) => setName(event.target.value)} /></Field>
          <Field label="Audience source"><select aria-label="Audience source" className={selectClass} value={source} onChange={(event) => changeAudience(event.target.value as AudiencePreview["source"])}>
            {Object.entries(audienceLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></Field>
          {source === "numbers" && <Field label="Phone numbers" hint="Separate numbers with commas or line breaks. Kenyan local and international formats are supported.">
            <Textarea aria-label="Phone numbers" value={numbers} rows={5} maxLength={100000} onChange={(event) => { setNumbers(event.target.value); setPreview(null); }} />
          </Field>}
          {source === "csv" && <Field label="Recipients CSV" hint="Put phone numbers in the first column. Other columns are ignored.">
            <Input aria-label="Recipients CSV" type="file" accept=".csv,text/csv" onChange={(event) => { setCSV(event.target.files?.[0] || null); setPreview(null); }} />
          </Field>}
          {source === "group" && <GroupPicker connectionId={connectionId} selected={group} onSelect={(value) => { setGroup(value); setPreview(null); }} />}
          <Button type="button" variant="outline" onClick={() => void previewAudience()}>{busy === "preview" ? "Reviewing audience…" : "Preview audience"}</Button>
          {preview && <AudienceReview data={preview.data} />}
          <TemplatePicker connectionId={connectionId} selected={template} onSelect={selectTemplate} />
          {template && !requirements.requiresAdvanced && <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={draft.advanced} onChange={(event) => {
              setAttachment(null); setAttachmentURL("");
              setDraft((value) => ({ ...value, advanced: event.target.checked }));
            }} /> Use native template parameters
          </label>}
          {template && (native ? <Field label="Native send components" hint="Enter a JSON array using Meta’s template send format.">
            <Textarea aria-label="Native send components" value={draft.nativeComponents} rows={5} onChange={(event) => setDraft((value) => ({ ...value, nativeComponents: event.target.value }))} />
          </Field> : requirements.fields.map(({ key, section, variable }) => <Field key={key} label={`${section} {{${variable}}}`}>
            <Input aria-label={`Template ${key}`} value={draft.values[key] || ""} onChange={(event) => setDraft((value) => ({ ...value, values: { ...value.values, [key]: event.target.value } }))} />
          </Field>))}
          {template && requirements.mediaKind && !native && <div className="space-y-3">
            <Field label="Attachment source"><select aria-label="Attachment source" className={selectClass} value={draft.mediaSource} onChange={(event) => {
              setAttachment(null); setAttachmentURL("");
              setDraft((value) => ({ ...value, mediaSource: event.target.value as typeof draft.mediaSource }));
            }}><option value="file">Upload file</option><option value="url">Public URL</option><option value="id">Meta media ID</option></select></Field>
            {fileMedia ? <Field label="Template attachment"><Input aria-label="Template attachment" type="file" accept={requirements.mediaKind === "image" ? "image/jpeg,image/png" : requirements.mediaKind === "video" ? "video/mp4" : "application/pdf"} onChange={(event) => {
              setAttachment(event.target.files?.[0] || null); setAttachmentURL("");
            }} /></Field> : draft.mediaSource === "url"
              ? <Field label="Attachment URL"><Input aria-label="Attachment URL" type="url" value={draft.mediaUrl} onChange={(event) => setDraft((value) => ({ ...value, mediaUrl: event.target.value }))} /></Field>
              : <Field label="Meta media ID"><Input aria-label="Meta media ID" value={draft.mediaId} onChange={(event) => setDraft((value) => ({ ...value, mediaId: event.target.value }))} /></Field>}
          </div>}
          <Field label="Consent reference" hint="Enter the source that documents permission to message this audience, such as a CRM segment or opt-in form.">
            <Input aria-label="Consent reference" maxLength={240} value={consentReference} onChange={(event) => setConsentReference(event.target.value)} />
          </Field>
          {!bulk && <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Schedule for later (EAT)" hint="Leave blank to queue now."><Input aria-label="Schedule for later (EAT)" type="datetime-local" value={schedule} onChange={(event) => setSchedule(event.target.value)} /></Field>
            <Field label="Daily batch size" hint="Leave blank to queue all eligible recipients together."><Input aria-label="Daily batch size" type="number" min={1} max={1000} value={batchSize} onChange={(event) => setBatchSize(event.target.value)} /></Field>
          </div>}
        </fieldset>
        {error && <div className="mt-4"><HistoryError error={error} /></div>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button type="button" onClick={() => void submit()} disabled={Boolean(busy) || (!pending && (!preview?.data.eligible_count || !template || !name.trim() || !consentReference.trim()))}>
            {busy === "submit" ? "Submitting…" : pending ? "Retry same submission" : schedule && !bulk ? "Schedule campaign" : "Confirm and queue"}
          </Button>
          {pending && <Button asChild variant="outline"><Link href={`${BASE}/campaigns`}>View campaigns</Link></Button>}
        </div>
      </CardContent>
    </Card>
  </div>;
}

function GroupPicker({ connectionId, selected, onSelect }: { connectionId: string; selected: CampaignGroup | null; onSelect: (group: CampaignGroup) => void }) {
  const [input, setInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const result = useHistory<{ data: CampaignGroup[]; has_more: boolean }>(connectionId, `/campaigns/groups${historyParams({ page: String(page), search })}`);
  const groups = result.data?.data || [];
  return <div className="space-y-2">
    <div className="flex gap-2">
      <Input aria-label="Find groups" placeholder="Find a shared group" maxLength={100} value={input} onChange={(event) => setInput(event.target.value)} />
      <Button type="button" variant="outline" onClick={() => { setSearch(input.trim()); setPage(1); }}>Find</Button>
    </div>
    {result.error && <HistoryError error={result.error} retry={result.refresh} />}
    <Field label="Shared group"><select aria-label="Shared group" className={selectClass} value={selected?.id ?? ""} onChange={(event) => {
      const group = groups.find((item) => item.id === Number(event.target.value));
      if (group) onSelect(group);
    }}>
      <option value="" disabled>{result.data ? "Select a group" : "Loading groups…"}</option>
      {selected && !groups.some((group) => group.id === selected.id) && <option value={selected.id}>{selected.name}</option>}
      {groups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
    </select></Field>
    {result.data?.data.length === 0 && <p className="text-sm text-muted-foreground">No active groups found.</p>}
    {(page > 1 || result.data?.has_more) && <div className="flex gap-2">
      <Button type="button" variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous groups</Button>
      <Button type="button" variant="outline" size="sm" disabled={!result.data?.has_more} onClick={() => setPage(page + 1)}>More groups</Button>
    </div>}
  </div>;
}

function TemplatePicker({ connectionId, selected, onSelect }: { connectionId: string; selected: TechProviderTemplate | null; onSelect: (template: TechProviderTemplate) => void }) {
  const [pages, setPages] = useState<string[]>([]);
  const result = useHistory<{ templates: TechProviderTemplate[]; paging: TemplatePaging }>(connectionId, `/campaigns/approved-templates${historyParams({ after: pages.at(-1) })}`);
  const templates = result.data?.templates.filter((item) => item.status === "APPROVED") || [];
  const key = selected ? templateKey(selected) : "";
  const next = result.data?.paging.has_next ? result.data.paging.after : undefined;
  return <div className="space-y-2">
    {result.error && <HistoryError error={result.error} retry={result.refresh} />}
    <Field label="Approved template"><select aria-label="Approved template" className={selectClass} value={key} onChange={(event) => {
      const item = templates.find((candidate) => templateKey(candidate) === event.target.value);
      if (item) onSelect(item);
    }}>
      <option value="" disabled>{result.data ? "Select a template and language" : "Loading templates…"}</option>
      {selected && !templates.some((item) => templateKey(item) === key) && <option value={key}>{selected.name} ({selected.language})</option>}
      {templates.map((item) => <option key={templateKey(item)} value={templateKey(item)}>{item.name} ({item.language})</option>)}
    </select></Field>
    {result.data && templates.length === 0 && <p className="text-sm text-muted-foreground">No approved templates on this page.</p>}
    {(pages.length > 0 || next) && <div className="flex gap-2">
      <Button type="button" size="sm" variant="outline" disabled={!pages.length} onClick={() => setPages(pages.slice(0, -1))}>Previous templates</Button>
      <Button type="button" size="sm" variant="outline" disabled={!next} onClick={() => { if (next) setPages([...pages, next]); }}>More templates</Button>
    </div>}
  </div>;
}

function AudienceReview({ data }: { data: AudiencePreview }) {
  return <div className="space-y-2 rounded-lg border bg-muted/30 p-3 text-sm" role="status">
    <p><strong>{data.eligible_count}</strong> eligible of {data.input_count} input rows</p>
    <p className="text-muted-foreground">{data.duplicate_count} duplicates · {data.invalid_rows.length} invalid · {data.inactive_count} inactive · {data.suppressed_count} opted out</p>
    {data.invalid_rows.length > 0 && <p>Invalid recipient rows {data.invalid_rows.slice(0, 15).join(", ")}{data.invalid_rows.length > 15 && "…"}</p>}
    {data.sample_recipients.length > 0 && <p className="break-words text-muted-foreground">Sample {data.sample_recipients.join(", ")}</p>}
  </div>;
}
