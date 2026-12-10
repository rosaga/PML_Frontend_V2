"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/whatsapp/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/whatsapp/ui/dialog";
import { Input } from "@/components/whatsapp/ui/input";
import { contactName, directoryPageSize, maxContactImportSize, type ContactFilters, type DirectoryContact, type DirectoryPage, type SearchField } from "@/lib/tech-provider/directory";
import { directoryQuery, uploadDirectoryContacts, useDirectory } from "@/lib/tech-provider/directory-api";
import { TechProviderHeader } from "./dashboard-shell";
import { HistoryError } from "./history-workspace";
import { TECH_PROVIDER_BASE as BASE } from "./navigation";
import { Field } from "./preview-ui";

export const directorySelect = "h-10 w-full rounded-md border border-input bg-background px-3 text-sm";

export function DirectoryScreen({ title, description, back, children }: {
  title: string; description: string; back?: "contacts" | "groups"; children: ReactNode;
}) {
  return <>
    <TechProviderHeader title={title} description={description} />
    <div className="space-y-5 p-4 sm:p-6">
      {back && <Button asChild variant="outline"><Link href={`${BASE}/${back}`}><ArrowLeft size={16} /> Back to {back}</Link></Button>}
      {children}
    </div>
  </>;
}

export function DirectoryTable({ headers, rows }: { headers: string[]; rows: ReactNode }) {
  return <div className="overflow-x-auto rounded-xl border bg-card">
    <table className="w-full text-left text-sm">
      <thead className="border-b bg-muted/40"><tr>
        {headers.map((name) => <th scope="col" key={name} className="whitespace-nowrap px-4 py-3 font-medium text-muted-foreground">{name}</th>)}
      </tr></thead>
      <tbody className="divide-y">{rows}</tbody>
    </table>
  </div>;
}

export function DirectoryPager({ page, hasMore, onPage }: { page: number; hasMore: boolean; onPage: (page: number) => void }) {
  if (page <= 1 && !hasMore) return null;
  return <div className="flex items-center justify-end gap-2 text-sm">
    <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>Previous</Button>
    <span>Page {page}</span>
    <Button variant="outline" size="sm" disabled={!hasMore} onClick={() => onPage(page + 1)}>Next</Button>
  </div>;
}

export function DirectorySearch({ onSearch }: { onSearch: (filters: ContactFilters) => void }) {
  const [query, setQuery] = useState("");
  const [field, setField] = useState<SearchField>("mobile");
  return <form className="flex flex-wrap gap-2" onSubmit={(event) => {
    event.preventDefault();
    const search = query.trim();
    onSearch({ field, search: field === "mobile" ? search.replace(/^\+/, "") : search });
  }}>
    <div className="w-36"><select aria-label="Search field" value={field} onChange={(event) => setField(event.target.value as SearchField)} className={directorySelect}>
      <option value="mobile">Phone number</option><option value="first">First name</option><option value="last">Last name</option>
    </select></div>
    <Input className="min-w-32 max-w-xs flex-1" aria-label="Search contacts" placeholder="Search contacts" maxLength={120} value={query} onChange={(event) => setQuery(event.target.value)} />
    <Button type="submit" variant="outline">Search</Button>
  </form>;
}

export function DirectoryState({ loading, error, retry, empty }: {
  loading?: boolean; error?: string; retry?: () => void; empty?: string;
}) {
  if (error) return <HistoryError error={error} retry={retry} />;
  if (loading) return <p role="status" className="p-4 text-sm text-muted-foreground">Loading directory…</p>;
  return empty ? <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">{empty}</p> : null;
}

export function useDirectoryAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const run = async (work: () => Promise<void>) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true); setError("");
    try { await work(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not complete this change."); }
    finally { lock.current = false; setBusy(false); }
  };
  return { busy, error, run };
}

export function ConfirmDirectoryAction({ title, detail, label, onConfirm }: {
  title: string; detail: string; label: string; onConfirm: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const action = useDirectoryAction();
  return <>
    <Button type="button" size="sm" variant="outline" onClick={() => setOpen(true)}>{label}</Button>
    <Dialog open={open} onOpenChange={(value) => { if (!action.busy) setOpen(value); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{detail}</DialogDescription></DialogHeader>
        {action.error && <HistoryError error={action.error} />}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={action.busy}>Cancel</Button>
          <Button type="button" variant="destructive" disabled={action.busy} onClick={() => void action.run(async () => {
            await onConfirm();
            setOpen(false);
          })}>{action.busy ? "Working…" : label}</Button>
        </div>
      </DialogContent>
    </Dialog>
  </>;
}

export function ImportContacts({ organization, group, onDone }: { organization: string; group?: string; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const action = useDirectoryAction();
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!file) return;
    void action.run(async () => {
      if (file.size > maxContactImportSize || !/\.csv$/i.test(file.name)) throw new Error("Choose a CSV up to 5 MiB.");
      await uploadDirectoryContacts(organization, file, group);
      setOpen(false);
      setFile(null);
      onDone();
    });
  };
  return <>
    <Button variant="outline" onClick={() => { setFile(null); setOpen(true); }}>Import CSV</Button>
    <Dialog open={open} onOpenChange={(value) => { if (!action.busy) setOpen(value); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Import contacts</DialogTitle><DialogDescription>
          {group ? "Add or update shared contacts and attach them to this group." : "Add or update shared contacts. Peakdata saves this import as a new group."}
        </DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <Field label="CSV file" hint="Include a header and put phone numbers in the first column. Optional columns include FIRST_NAME, LAST_NAME, and EMAIL.">
            <Input type="file" aria-label="CSV file" accept=".csv,text/csv" disabled={action.busy} onChange={(event) => setFile(event.target.files?.[0] || null)} />
          </Field>
          {action.error && <HistoryError error={action.error} />}
          <Button type="submit" disabled={!file || action.busy}>{action.busy ? "Importing…" : "Import contacts"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}

export function PickContact({ organization, label, onSelect }: {
  organization: string; label: string; onSelect: (contact: DirectoryContact) => Promise<void> | void;
}) {
  const [open, setOpen] = useState(false);
  return <>
    <Button type="button" variant="outline" onClick={() => setOpen(true)}>{label}</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{label}</DialogTitle><DialogDescription>Choose an active contact in this organization.</DialogDescription></DialogHeader>
        {open && <ContactOptions organization={organization} onSelect={async (contact) => { await onSelect(contact); setOpen(false); }} />}
      </DialogContent>
    </Dialog>
  </>;
}

function ContactOptions({ organization, onSelect }: { organization: string; onSelect: (contact: DirectoryContact) => Promise<void> }) {
  const [filters, setFilters] = useState<ContactFilters>({});
  const [page, setPage] = useState(1);
  const result = useDirectory<DirectoryPage<DirectoryContact>>(organization, `contacts${directoryQuery({ ...filters, status: "ACTIVE" }, page)}`);
  const action = useDirectoryAction();
  return <div className="space-y-3">
    <DirectorySearch onSearch={(next) => { setFilters(next); setPage(1); }} />
    <DirectoryState error={result.error} retry={result.refresh} loading={!result.data} empty={!result.data?.data?.length ? "No matching contacts." : undefined} />
    {action.error && <HistoryError error={action.error} />}
    <ul className="divide-y">
      {result.data?.data?.map((contact) => <li key={contact.id}>
        <Button className="h-auto w-full justify-start whitespace-normal text-left" variant="ghost" disabled={action.busy} onClick={() => void action.run(() => onSelect(contact))}>
          {contactName(contact) || contact.mobile_no}{contactName(contact) && <span className="text-muted-foreground">{contact.mobile_no}</span>}
        </Button>
      </li>)}
    </ul>
    <DirectoryPager page={page} hasMore={page * directoryPageSize < (result.data?.count || 0)} onPage={setPage} />
  </div>;
}
