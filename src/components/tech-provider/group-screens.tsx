"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/whatsapp/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/whatsapp/ui/dialog";
import { Input } from "@/components/whatsapp/ui/input";
import { Textarea } from "@/components/whatsapp/ui/textarea";
import { contactName, directoryPageSize, type DirectoryGroup, type DirectoryMember, type DirectoryPage } from "@/lib/tech-provider/directory";
import { directoryRequest, useDirectory } from "@/lib/tech-provider/directory-api";
import { formatHistoryTime, historyParams } from "@/lib/tech-provider/history-api";
import { useTechProviderWorkspace } from "./dashboard-shell";
import { ConfirmDirectoryAction, DirectoryPager, DirectoryScreen, DirectoryState, DirectoryTable, ImportContacts, PickContact, useDirectoryAction } from "./directory-ui";
import { HistoryError } from "./history-workspace";
import { TECH_PROVIDER_BASE as BASE } from "./navigation";
import { Field } from "./preview-ui";

export function GroupsScreen() {
  const { organizationId } = useTechProviderWorkspace();
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const result = useDirectory<DirectoryPage<DirectoryGroup>>(organizationId, `groups${historyParams({ search: query, page: String(page) })}`);
  const groups = result.data?.data || [];
  return <DirectoryScreen title="Groups" description="Manage shared contact groups and campaign audiences">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <GroupSearch label="Search groups" onSearch={(value) => { setQuery(value); setPage(1); }} />
      <NewGroup organization={organizationId} />
    </div>
    <DirectoryState loading={!result.data} error={result.error} retry={result.refresh} empty={!groups.length ? "No matching groups." : undefined} />
    {!!groups.length && <DirectoryTable headers={["Group", "Description", "Contacts", "Created", ""]} rows={groups.map((group) => <tr key={group.id}>
      <td className="px-4 py-3 font-medium"><Link href={`${BASE}/groups/${group.id}`} className="text-primary hover:underline">{group.name}</Link></td>
      <td className="max-w-96 break-words px-4 py-3">{group.description}</td>
      <td className="px-4 py-3">{group.contact_count ?? "—"}</td>
      <td className="whitespace-nowrap px-4 py-3">{group.created_at ? formatHistoryTime(group.created_at) : "—"}</td>
      <td className="px-4 py-3"><Button asChild variant="outline" size="sm"><Link href={`${BASE}/groups/${group.id}`}>View group</Link></Button></td>
    </tr>)} />}
    <DirectoryPager page={page} hasMore={page * directoryPageSize < (result.data?.count || 0)} onPage={setPage} />
  </DirectoryScreen>;
}

function GroupSearch({ label, onSearch }: { label: string; onSearch: (value: string) => void }) {
  const [value, setValue] = useState("");
  return <form className="flex gap-2" onSubmit={(event) => { event.preventDefault(); onSearch(value.trim()); }}>
    <Input aria-label={label} placeholder={label} maxLength={120} value={value} onChange={(event) => setValue(event.target.value)} />
    <Button type="submit" variant="outline">Search</Button>
  </form>;
}

function NewGroup({ organization }: { organization: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const action = useDirectoryAction();
  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    void action.run(async () => {
      const group = await directoryRequest<DirectoryGroup>(organization, "groups", { method: "POST", body: { name, description } });
      if (!group?.id) throw new Error("The group response was unavailable. Check Groups before creating it again.");
      setOpen(false);
      router.push(`${BASE}/groups/${group.id}`);
    });
  };
  return <>
    <Button type="button" onClick={() => { setName(""); setDescription(""); setOpen(true); }}><Plus size={16} /> Create group</Button>
    <Dialog open={open} onOpenChange={(value) => { if (!action.busy) setOpen(value); }}>
      <DialogContent>
        <DialogHeader><DialogTitle>Create group</DialogTitle><DialogDescription>Save a group in the organization’s shared directory.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={save}>
          <Field label="Group name"><Input aria-label="Group name" maxLength={64} required value={name} onChange={(event) => setName(event.target.value)} /></Field>
          <Field label="Description"><Textarea aria-label="Description" maxLength={1000} value={description} onChange={(event) => setDescription(event.target.value)} /></Field>
          {action.error && <HistoryError error={action.error} />}
          <Button type="submit" disabled={action.busy || !name.trim()}>{action.busy ? "Creating…" : "Create group"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}

export function GroupDetailsScreen({ id }: { id: string }) {
  const { organizationId } = useTechProviderWorkspace();
  const router = useRouter();
  const group = useDirectory<DirectoryPage<DirectoryGroup>>(organizationId, `groups/${encodeURIComponent(id)}`);
  const entry = group.data?.data?.[0];
  return <DirectoryScreen title="Group details" description="Manage shared group membership" back="groups">
    <DirectoryState loading={!group.data} error={group.error} retry={group.refresh} empty={!entry ? "Group not found." : undefined} />
    {entry && <>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 className="break-words text-xl font-semibold">{entry.name}</h2><p className="break-words text-sm text-muted-foreground">{entry.description}</p></div>
        <ConfirmDirectoryAction title="Remove this shared group?" detail="This removes the group from the shared directory. Its contacts stay available."
          label="Remove group" onConfirm={async () => {
            await directoryRequest(organizationId, `groups/${entry.id}`, { method: "DELETE" });
            router.push(`${BASE}/groups`);
          }} />
      </div>
      <GroupMembers organization={organizationId} group={entry.id} onMembershipChange={group.refresh} />
    </>}
  </DirectoryScreen>;
}

function GroupMembers({ organization, group, onMembershipChange }: { organization: string; group: number; onMembershipChange: () => void }) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState("");
  const path = `groups/${group}/members`;
  const members = useDirectory<DirectoryPage<DirectoryMember>>(organization, `${path}${historyParams({ search, page: String(page) })}`);
  const items = members.data?.data || [];
  const refresh = (message: string) => {
    members.refresh();
    onMembershipChange();
    setNotice(message);
  };
  return <div className="space-y-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <GroupSearch label="Find member by number" onSearch={(value) => { setSearch(value.replace(/^\+/, "")); setPage(1); }} />
      <div className="flex flex-wrap gap-2">
        <ImportContacts organization={organization} group={String(group)} onDone={() => refresh("Contacts imported into this group.")} />
        <PickContact organization={organization} label="Add existing contact" onSelect={async (contact) => {
          await directoryRequest(organization, path, { method: "POST", body: { contact_ids: [contact.id] } });
          refresh("Contact added to this group.");
        }} />
      </div>
    </div>
    {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    <DirectoryState loading={!members.data} error={members.error} retry={members.refresh} empty={!items.length ? "No matching group members." : undefined} />
    {!!items.length && <DirectoryTable headers={["Contact", "Phone number", "Status", "Added", ""]} rows={items.map((item) => <tr key={item.id}>
      <td className="px-4 py-3 font-medium"><Link href={`${BASE}/contacts/${item.contact_id}`} className="text-primary hover:underline">{item.contact ? contactName(item.contact) || item.contact.mobile_no : "Contact details"}</Link></td>
      <td className="whitespace-nowrap px-4 py-3">{item.contact?.mobile_no || "—"}</td>
      <td className="px-4 py-3">{item.contact?.status === "ACTIVE" ? "Active" : "Inactive"}</td>
      <td className="whitespace-nowrap px-4 py-3">{item.created_at ? formatHistoryTime(item.created_at) : "—"}</td>
      <td className="whitespace-nowrap px-4 py-3"><ConfirmDirectoryAction title="Remove this group member?" detail="The contact stays in your organization’s shared directory."
        label="Remove member" onConfirm={async () => {
          await directoryRequest(organization, `${path}/${item.contact_id}`, { method: "DELETE" });
          if (items.length === 1 && page > 1) setPage(page - 1);
          refresh("Group member removed.");
        }} /></td>
    </tr>)} />}
    <DirectoryPager page={page} hasMore={page * directoryPageSize < (members.data?.count || 0)} onPage={setPage} />
  </div>;
}
