"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, type FormEvent } from "react";
import { Download, Plus } from "lucide-react";
import { Badge } from "@/components/whatsapp/ui/badge";
import { Button } from "@/components/whatsapp/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/whatsapp/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/whatsapp/ui/dialog";
import { Input } from "@/components/whatsapp/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/whatsapp/ui/tabs";
import { contactField, contactName, directoryPageSize, normalizeDirectoryPhone, type ContactFilters, type DirectoryContact, type DirectoryPage } from "@/lib/tech-provider/directory";
import { directoryQuery, directoryRequest, exportDirectoryContacts, useDirectory } from "@/lib/tech-provider/directory-api";
import { formatHistoryTime, historyParams, messageText, type MessagePage } from "@/lib/tech-provider/history-api";
import { useHistory } from "@/lib/tech-provider/use-history";
import { useTechProviderWorkspace } from "./dashboard-shell";
import { ConfirmDirectoryAction, DirectoryPager, DirectoryScreen, DirectorySearch, DirectoryState, DirectoryTable, directorySelect, ImportContacts, PickContact, useDirectoryAction } from "./directory-ui";
import { HistoryError } from "./history-workspace";
import { TECH_PROVIDER_BASE as BASE } from "./navigation";
import { Field } from "./preview-ui";

type TagsResult = DirectoryPage<string>;
type OptOutPage = { data: { peer_id: string; changed_at: string }[]; next_offset?: number };
const contactPath = (id: number) => `${BASE}/contacts/${id}`;
const statusText = (contact: DirectoryContact) => contact.status === "ACTIVE" ? "Active" : "Inactive";

export function ContactsScreen() {
  const { organizationId } = useTechProviderWorkspace();
  const [tab, setTab] = useState("active");
  return <DirectoryScreen title="Contacts" description="Manage contacts shared across your organization’s apps">
    <Tabs value={tab} onValueChange={setTab}>
      <TabsList className="mb-4 flex h-auto w-fit max-w-full flex-wrap">
        <TabsTrigger value="active">Active contacts</TabsTrigger>
        <TabsTrigger value="inactive">Inactive contacts</TabsTrigger>
        <TabsTrigger value="opted-out">Opted out</TabsTrigger>
      </TabsList>
      <TabsContent value="active"><ContactList organization={organizationId} status="ACTIVE" /></TabsContent>
      <TabsContent value="inactive"><ContactList organization={organizationId} status="DEACTIVE" /></TabsContent>
      <TabsContent value="opted-out"><OptOutDirectory /></TabsContent>
    </Tabs>
  </DirectoryScreen>;
}

function ContactList({ organization, status }: { organization: string; status: "ACTIVE" | "DEACTIVE" }) {
  const [filters, setFilters] = useState<ContactFilters>({});
  const [page, setPage] = useState(1);
  const tags = useDirectory<TagsResult>(organization, "tags");
  const current = { ...filters, status };
  const result = useDirectory<DirectoryPage<DirectoryContact>>(organization, `contacts${directoryQuery(current, page)}`);
  const exportContacts = useDirectoryAction();
  const [notice, setNotice] = useState("");
  const tagOptions = (tags.data?.data || []).slice().sort((a, b) => a.localeCompare(b));
  const refresh = (message: string) => {
    setPage(1);
    result.refresh();
    tags.refresh();
    setNotice(message);
  };
  return <div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex flex-wrap gap-2">
        <DirectorySearch onSearch={(next) => { setFilters((prev) => ({ ...prev, ...next })); setPage(1); }} />
        <select aria-label="Filter by tag" className={`${directorySelect} w-36`} value={filters.tag || ""} onChange={(event) => {
          setFilters((previous) => ({ ...previous, tag: event.target.value })); setPage(1);
        }}><option value="">All tags</option>{tagOptions.map((tag) => <option key={tag}>{tag}</option>)}</select>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => void exportContacts.run(() => exportDirectoryContacts(organization, current))} disabled={exportContacts.busy || !result.data?.count}>
          <Download size={16} /> {exportContacts.busy ? "Exporting…" : "Export CSV"}
        </Button>
        {status === "ACTIVE" && <>
          <ImportContacts organization={organization} onDone={() => refresh("Contacts imported.")} />
          <NewContact organization={organization} tags={tagOptions} onDone={() => refresh("Contact added.")} />
        </>}
      </div>
    </div>
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    {tags.error && <HistoryError error={tags.error} retry={tags.refresh} />}
    {exportContacts.error && <HistoryError error={exportContacts.error} />}
    <ContactResults result={result} />
    <DirectoryPager page={page} hasMore={page * directoryPageSize < (result.data?.count || 0)} onPage={setPage} />
  </div>;
}

function ContactResults({ result }: { result: ReturnType<typeof useDirectory<DirectoryPage<DirectoryContact>>> }) {
  const rows = result.data?.data || [];
  return <>
    <DirectoryState loading={!result.data} error={result.error} retry={result.refresh} empty={!rows.length ? "No matching contacts." : undefined} />
    {!!rows.length && <DirectoryTable headers={["Name", "Phone number", "Tag", "Status", ""]} rows={rows.map((row) => <tr key={row.id}>
      <td className="px-4 py-3 font-medium">{contactName(row) || "—"}</td>
      <td className="whitespace-nowrap px-4 py-3">{row.mobile_no}</td>
      <td className="px-4 py-3">{row.label ? <Badge variant="outline">{row.label}</Badge> : "—"}</td>
      <td className="px-4 py-3">{statusText(row)}</td>
      <td className="px-4 py-3"><Button asChild variant="outline" size="sm"><Link href={contactPath(row.id)}>View contact</Link></Button></td>
    </tr>)} />}
  </>;
}

function NewContact({ organization, tags, onDone }: { organization: string; tags: string[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return <>
    <Button onClick={() => setOpen(true)}><Plus size={16} /> Add contact</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent>
        <DialogHeader><DialogTitle>Add contact</DialogTitle><DialogDescription>Create a shared Peakdata contact for this organization.</DialogDescription></DialogHeader>
        {open && <ContactForm organization={organization} tags={tags} onSaved={() => { setOpen(false); onDone(); }} />}
      </DialogContent>
    </Dialog>
  </>;
}

function ContactForm({ organization, contact, tags, onSaved }: {
  organization: string; contact?: DirectoryContact; tags: string[]; onSaved: () => void;
}) {
  const [first, setFirst] = useState(contact ? contactField(contact, "first_name") : "");
  const [last, setLast] = useState(contact ? contactField(contact, "last_name") : "");
  const [phone, setPhone] = useState(contact?.mobile_no || "");
  const [email, setEmail] = useState(contact ? contactField(contact, "email") : "");
  const [tag, setTag] = useState(contact?.label || "");
  const action = useDirectoryAction();
  const save = (event: FormEvent) => {
    event.preventDefault();
    void action.run(async () => {
      const normalized = normalizeDirectoryPhone(phone);
      if (!contact && !normalized) throw new Error("Enter a valid number with a country code or a Kenyan local number.");
      const fields = { first_name: first, last_name: last, label: tag };
      if (contact) {
        await directoryRequest(organization, `contacts/${contact.id}/details`, { method: "PATCH", body: fields });
      } else {
        await directoryRequest(organization, "contacts", { method: "POST", body: { ...fields, email, mobile_no: normalized } });
      }
      onSaved();
    });
  };

  return <form className="space-y-4" onSubmit={save}>
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="First name"><Input aria-label="First name" maxLength={100} value={first} onChange={(event) => setFirst(event.target.value)} /></Field>
      <Field label="Last name"><Input aria-label="Last name" maxLength={100} value={last} onChange={(event) => setLast(event.target.value)} /></Field>
    </div>
    <Field label="Phone number"><Input aria-label="Phone number" type="tel" required maxLength={32} readOnly={Boolean(contact)} value={phone} onChange={(event) => setPhone(event.target.value)} /></Field>
    {(!contact || email) && <Field label="Email"><Input aria-label="Email" type="email" readOnly={Boolean(contact)} maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} /></Field>}
    <TagField value={tag} tags={tags} onChange={setTag} />
    {action.error && <HistoryError error={action.error} />}
    <Button type="submit" disabled={action.busy}>{action.busy ? "Saving…" : contact ? "Save contact" : "Add contact"}</Button>
  </form>;
}

function TagField({ value, tags, onChange }: { value: string; tags: string[]; onChange: (value: string) => void }) {
  const lookup = useId();
  return <Field label="Tag" hint="Choose an existing tag or enter a new one. Clear the field to remove the tag.">
    <Input aria-label="Tag" value={value} list={lookup} maxLength={55} onChange={(event) => onChange(event.target.value)} />
    <datalist id={lookup}>{tags.map((tag) => <option key={tag} value={tag} />)}</datalist>
  </Field>;
}

export function ContactDetailsScreen({ id }: { id: string }) {
  const { organizationId, account } = useTechProviderWorkspace();
  const router = useRouter();
  const result = useDirectory<DirectoryPage<DirectoryContact>>(organizationId, `contacts/${encodeURIComponent(id)}`);
  const tags = useDirectory<TagsResult>(organizationId, "tags");
  const [notice, setNotice] = useState("");
  const state = useDirectoryAction();
  const contact = result.data?.data?.[0];
  const refresh = (message: string) => {
    setNotice(message);
    result.refresh();
    tags.refresh();
  };
  const phone = contact ? normalizeDirectoryPhone(contact.mobile_no) : "";
  return <DirectoryScreen title="Contact details" description="Manage the shared contact" back="contacts">
    <DirectoryState loading={!result.data} error={result.error} retry={result.refresh} empty={!contact ? "Contact not found." : undefined} />
    {contact && <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,28rem)_minmax(0,1fr)]">
      <Card><CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2"><CardTitle>{contactName(contact) || contact.mobile_no}</CardTitle><Badge variant="outline">{statusText(contact)}</Badge></div>
      </CardHeader><CardContent className="space-y-4">
        <ContactForm key={contact.id} organization={organizationId} contact={contact} tags={tags.data?.data || []} onSaved={() => refresh("Contact saved.")} />
        {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
        {state.error && <HistoryError error={state.error} />}
        <div className="flex flex-wrap gap-2 border-t pt-4">
          {contact.status === "ACTIVE" ?
            <ConfirmDirectoryAction title="Deactivate this contact?" detail="The contact will move to the inactive list and be excluded from new group campaign previews."
              label="Deactivate" onConfirm={async () => {
                await directoryRequest(organizationId, `contacts/${contact.id}/deactivate`, { method: "PATCH" });
                refresh("Contact deactivated.");
              }} /> :
            <Button type="button" variant="outline" size="sm" disabled={state.busy} onClick={() => void state.run(async () => {
              await directoryRequest(organizationId, `contacts/${contact.id}/reactivate`, { method: "PATCH" });
              refresh("Contact reactivated.");
            })}>Reactivate</Button>}
          <ConfirmDirectoryAction title="Remove this shared contact?" detail="This removes the contact from your organization’s shared directory."
            label="Remove contact" onConfirm={async () => {
              await directoryRequest(organizationId, `contacts/${contact.id}`, { method: "DELETE" });
              router.push(`${BASE}/contacts`);
            }} />
        </div>
      </CardContent></Card>
      {account?.meta_connection_id && phone && <ContactMessaging connection={account.meta_connection_id} phone={phone} />}
    </div>}
  </DirectoryScreen>;
}

function ContactMessaging({ connection, phone }: { connection: string; phone: string }) {
  const result = useHistory<MessagePage>(connection, `/messages${historyParams({ peer: phone })}`);
  const preferences = useHistory<OptOutPage>(connection, `/contacts/opt-outs${historyParams({ search: phone })}`);
  const optOut = preferences.data?.data.find((row) => row.peer_id === phone);
  const recent = result.data?.data.slice(0, 5) || [];
  return <Card><CardHeader><CardTitle>WhatsApp activity</CardTitle></CardHeader>
    <CardContent className="space-y-4">
      {optOut && <p className="text-sm"><Badge variant="secondary">Opted out</Badge> {formatHistoryTime(optOut.changed_at)}</p>}
      <DirectoryState loading={!result.data} error={result.error} retry={result.refresh} empty={!recent.length ? "No Tech Provider messages for this contact." : undefined} />
      {!!recent.length && <>
        <ul className="divide-y">
          {recent.map((message) => <li key={message.id} className="space-y-1 py-3">
            <p className="break-words text-sm">{messageText(message)}</p>
            <p className="text-xs capitalize text-muted-foreground">{message.direction} · {message.status} · {formatHistoryTime(message.occurred_at)}</p>
          </li>)}
        </ul>
        <Button asChild variant="outline"><Link href={`${BASE}/inbox/${phone}`}>Open Inbox conversation</Link></Button>
      </>}
    </CardContent>
  </Card>;
}

function OptOutDirectory() {
  const { account, accountLoading, accountError, refreshAccount } = useTechProviderWorkspace();
  if (accountLoading || accountError) return <DirectoryState loading={accountLoading} error={accountError} retry={refreshAccount} />;
  if (!account?.meta_connection_id) return <p className="rounded-xl border bg-card p-5 text-sm text-muted-foreground">Connect WhatsApp Business to view opt-outs for this sender.</p>;
  return <OptOutList key={account.meta_connection_id} connection={account.meta_connection_id} />;
}

function OptOutList({ connection }: { connection: string }) {
  const [number, setNumber] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const result = useHistory<OptOutPage>(connection, `/contacts/opt-outs${historyParams({ search, offset: String((page - 1) * 50) })}`, 10000);
  return <div className="space-y-4">
    <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); setSearch(number.trim().replace(/^\+/, "")); setPage(1); }}>
      <Input className="max-w-xs" aria-label="Find opted-out contact" placeholder="Search by number" value={number} onChange={(event) => setNumber(event.target.value)} />
      <Button type="submit" variant="outline">Search</Button>
    </form>
    <DirectoryState loading={!result.data} error={result.error} retry={result.refresh} empty={!result.data?.data.length ? "No matching opt-outs." : undefined} />
    {!!result.data?.data.length && <DirectoryTable headers={["Recipient", "Opted out at", "Source"]} rows={result.data.data.map((row) => <tr key={row.peer_id}>
      <td className="px-4 py-3"><Link href={`${BASE}/inbox/${encodeURIComponent(row.peer_id)}`} className="font-medium text-primary hover:underline">{row.peer_id}</Link></td>
      <td className="whitespace-nowrap px-4 py-3">{formatHistoryTime(row.changed_at)}</td>
      <td className="px-4 py-3">WhatsApp STOP message</td>
    </tr>)} />}
    <DirectoryPager page={page} hasMore={result.data?.next_offset !== undefined} onPage={setPage} />
  </div>;
}

export function TagsScreen() {
  const { organizationId } = useTechProviderWorkspace();
  const [selected, setSelected] = useState("");
  const [page, setPage] = useState(1);
  const [assignTo, setAssignTo] = useState<DirectoryContact | null>(null);
  const [tag, setTag] = useState("");
  const [notice, setNotice] = useState("");
  const action = useDirectoryAction();
  const tags = useDirectory<TagsResult>(organizationId, "tags");
  const rows = useDirectory<DirectoryPage<DirectoryContact>>(organizationId, selected ? `contacts${directoryQuery({ tag: selected }, page)}` : "");
  const options = (tags.data?.data || []).slice().sort((a, b) => a.localeCompare(b));
  return <DirectoryScreen title="Tags" description="Browse shared tags. Each contact can have one tag.">
    <PickContact organization={organizationId} label="Assign a tag" onSelect={(contact) => { setAssignTo(contact); setTag(contact.label || selected); }} />
    {assignTo && <form className="space-y-3 rounded-xl border bg-card p-4" onSubmit={(event) => {
      event.preventDefault();
      void action.run(async () => {
        await directoryRequest(organizationId, `contacts/${assignTo.id}/details`, { method: "PATCH", body: { label: tag } });
        setAssignTo(null);
        setSelected(tag.trim());
        setPage(1);
        setNotice(tag.trim() ? "Tag assigned." : "Tag removed.");
        tags.refresh();
        rows.refresh();
      });
    }}>
      <p className="font-medium">{contactName(assignTo) || assignTo.mobile_no}</p>
      <TagField value={tag} tags={options} onChange={setTag} />
      {action.error && <HistoryError error={action.error} />}
      <div className="flex gap-2"><Button type="submit" disabled={action.busy}>Save tag</Button><Button variant="outline" type="button" disabled={action.busy} onClick={() => setAssignTo(null)}>Cancel</Button></div>
    </form>}
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <Card><CardHeader><CardTitle>Shared tags</CardTitle></CardHeader><CardContent className="space-y-2">
        <DirectoryState loading={!tags.data} error={tags.error} retry={tags.refresh} empty={!options.length ? "No shared tags yet." : undefined} />
        {options.map((option) => <Button type="button" key={option} variant={selected === option ? "secondary" : "ghost"} className="w-full justify-start"
          aria-pressed={selected === option} onClick={() => { setSelected(option); setPage(1); }}>{option}</Button>)}
      </CardContent></Card>
      <div className="space-y-4">
        {selected ? <><h2 className="font-medium">{selected}</h2><ContactResults result={rows} />
          <DirectoryPager page={page} hasMore={page * directoryPageSize < (rows.data?.count || 0)} onPage={setPage} /></>
          : <p className="text-sm text-muted-foreground">Select a tag to see its contacts.</p>}
      </div>
    </div>
  </DirectoryScreen>;
}
