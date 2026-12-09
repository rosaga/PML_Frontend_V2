"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowLeft, MessageSquare } from "lucide-react";
import { Button } from "@/components/whatsapp/ui/button";
import { Input } from "@/components/whatsapp/ui/input";
import { cn } from "@/lib/whatsapp/utils";
import { formatHistoryTime, getHistory, historyParams, markInboxRead, messageText, searchContactNames, type InboxPage, type MessagePage } from "@/lib/tech-provider/history-api";
import { useContactNames, useHistory } from "@/lib/tech-provider/use-history";
import { TechProviderHeader } from "./dashboard-shell";
import { HistoryError, HistoryWorkspace, MessageAttachment } from "./history-workspace";
import { TECH_PROVIDER_BASE as BASE } from "./navigation";
import { SingleMessageComposer } from "./single-message-composer";

export function InboxScreen({ peer }: { peer?: string }) {
  return <>
    <TechProviderHeader title="Inbox" description="View and reply to WhatsApp conversations" />
    <div className="p-4 sm:p-6">
      <HistoryWorkspace>{(connectionId, externalId) =>
        <Inbox key={connectionId} connectionId={connectionId} externalId={externalId} peer={peer} />
      }</HistoryWorkspace>
    </div>
  </>;
}

function Inbox({ connectionId, externalId, peer }: { connectionId: string; externalId: string; peer?: string }) {
  const [draft, setDraft] = useState("");
  const [search, setSearch] = useState("");
  const [offset, setOffset] = useState(0);
  const [matches, setMatches] = useState<{ search: string; peers: string[] }>({ search: "", peers: [] });
  useEffect(() => {
    if (!search || /^[\d +().-]+$/.test(search)) return;
    const controller = new AbortController();
    searchContactNames(externalId, search, controller.signal)
      .then((names) => { if (!controller.signal.aborted) setMatches({ search, peers: Object.keys(names) }); })
      .catch(() => {});
    return () => controller.abort();
  }, [search, externalId]);
  const matchingContacts = matches.search === search ? matches.peers.join(",") : undefined;
  const list = useHistory<InboxPage>(connectionId, `/conversations${historyParams({
    search, offset: String(offset), matching_contacts: matchingContacts,
  })}`, 12000);
  const names = useContactNames(externalId, list.data?.data.map((item) => item.peer_id) ?? []);
  const applySearch = (event: FormEvent) => {
    event.preventDefault();
    setSearch(draft.trim());
    setOffset(0);
  };

  return <div className="grid min-h-[32rem] overflow-hidden rounded-xl border bg-card lg:grid-cols-[minmax(16rem,20rem)_minmax(0,1fr)]">
    <aside className={cn("min-w-0 border-border lg:border-r", peer && "hidden lg:block")}>
      <form onSubmit={applySearch} className="flex gap-2 border-b p-3">
        <Input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={160} aria-label="Search conversations" placeholder="Name or number" />
        <Button type="submit" variant="outline">Search</Button>
      </form>
      {list.error && <div className="p-3"><HistoryError error={list.error} retry={list.refresh} /></div>}
      {!list.data && !list.error && <p role="status" className="p-4 text-sm text-muted-foreground">Loading conversations…</p>}
      {list.data?.data.length === 0 && <p className="p-6 text-sm text-muted-foreground">{search ? "No matching conversations." : "No conversations yet."}</p>}
      <nav aria-label="WhatsApp conversations" className="divide-y">
        {list.data?.data.map((item) => {
          const title = names[item.peer_id] || item.profile_name || item.peer_id;
          return <Link key={item.peer_id} href={`${BASE}/inbox/${encodeURIComponent(item.peer_id)}`}
            aria-current={peer === item.peer_id ? "page" : undefined}
            className={cn("block space-y-1 px-4 py-3 hover:bg-muted/70", peer === item.peer_id && "bg-muted")}>
            <div className="flex justify-between gap-2">
              <span className="truncate text-sm font-medium">{title}</span>
              {item.unread_count > 0 && <span className="rounded-full bg-primary px-2 text-xs leading-5 text-primary-foreground" aria-label={`${item.unread_count} unread`}>{item.unread_count}</span>}
            </div>
            {title !== item.peer_id && <p className="truncate text-xs text-muted-foreground">{item.peer_id}</p>}
            <p className="truncate text-sm text-muted-foreground">{item.latest_content || (item.latest_kind === "unknown" ? "Message content unavailable" : item.latest_kind)}</p>
            <time dateTime={item.latest_at} className="block text-xs text-muted-foreground">{formatHistoryTime(item.latest_at)}</time>
          </Link>;
        })}
      </nav>
      {(offset > 0 || list.data?.next_offset !== undefined) && <div className="flex justify-between gap-2 border-t p-3">
        <Button size="sm" variant="outline" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 30))}>Previous</Button>
        <Button size="sm" variant="outline" disabled={list.data?.next_offset === undefined} onClick={() => setOffset(list.data?.next_offset ?? offset)}>Next</Button>
      </div>}
    </aside>
    {peer ? <Thread key={peer} connectionId={connectionId} externalId={externalId} peer={peer} onUpdate={list.refresh} /> :
      <div className="hidden items-center justify-center gap-3 text-sm text-muted-foreground lg:flex"><MessageSquare size={22} />Select a conversation</div>}
  </div>;
}

function Thread({ connectionId, externalId, peer, onUpdate }: {
  connectionId: string; externalId: string; peer: string; onUpdate: () => void;
}) {
  const endpoint = `/conversations/${encodeURIComponent(peer)}/messages`;
  const thread = useHistory<MessagePage>(connectionId, endpoint, 8000);
  const names = useContactNames(externalId, [peer]);
  const [pages, setPages] = useState<MessagePage[]>([]);
  const [paging, setPaging] = useState(false);
  const [pageError, setPageError] = useState("");
  const [readError, setReadError] = useState("");
  const [reply, setReply] = useState(false);
  const readIDs = useRef(new Set<string>());
  const panel = useRef<HTMLDivElement>(null);
  const page = thread.data;
  const cursor = pages.length ? pages[pages.length - 1].next_cursor : page?.next_cursor;
  const byID = new Map([...pages.slice().reverse().flatMap((entry) => entry.data), ...(page?.data ?? [])].map((item) => [item.id, item]));
  const messages = Array.from(byID.values()).sort((a, b) => Date.parse(a.occurred_at) - Date.parse(b.occurred_at) || a.id.localeCompare(b.id));

  useEffect(() => {
    if (page && panel.current && !pages.length) panel.current.scrollTop = panel.current.scrollHeight;
  }, [page, pages.length]);

  useEffect(() => {
    if (!page) return;
    const controller = new AbortController();
    const pagesToRead = [page, ...pages];
    const mark = async () => {
      if (document.visibilityState === "hidden") return;
      const ids = Array.from(new Set(pagesToRead.flatMap((entry) => entry.data)
        .filter((item) => item.direction === "inbound" && !readIDs.current.has(item.id)).map((item) => item.id)));
      if (!ids.length) return;
      try {
        for (let index = 0; index < ids.length && !controller.signal.aborted; index += 100) {
          const batch = ids.slice(index, index + 100);
          await markInboxRead(connectionId, peer, batch, AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]));
          batch.forEach((id) => readIDs.current.add(id));
        }
        if (!controller.signal.aborted) { setReadError(""); onUpdate(); }
      } catch {
        if (!controller.signal.aborted) setReadError("Could not update unread messages. The inbox will retry.");
      }
    };
    void mark();
    document.addEventListener("visibilitychange", mark);
    return () => { controller.abort(); document.removeEventListener("visibilitychange", mark); };
  }, [connectionId, peer, page, pages, onUpdate]);

  const loadOlder = async () => {
    if (!cursor || paging) return;
    setPaging(true);
    setPageError("");
    try {
      const result = await getHistory<MessagePage>(connectionId, endpoint + historyParams({ cursor }), AbortSignal.timeout(25000));
      setPages((current) => [...current, result]);
    } catch (reason) {
      setPageError(reason instanceof Error ? reason.message : "Could not load older messages.");
    } finally {
      setPaging(false);
    }
  };

  const conversation = page?.conversation;
  const name = names[peer] || conversation?.profile_name || peer;
  const windowOpen = Boolean(conversation?.last_inbound_at && Date.parse(conversation.last_inbound_at) + 86400000 > Date.now());
  const canReply = /^[1-9][0-9]{6,14}$/.test(peer);
  return <section aria-label="Conversation" className="min-w-0">
    <header className="flex items-center gap-3 border-b p-4">
      <Button asChild variant="ghost" size="sm" className="lg:hidden"><Link href={`${BASE}/inbox`} aria-label="Back to Inbox"><ArrowLeft size={18} /></Link></Button>
      <div className="min-w-0 flex-1"><h2 className="break-words font-semibold">{name}</h2>{name !== peer && <p className="text-sm text-muted-foreground">{peer}</p>}</div>
      {page && canReply && <Button size="sm" variant={reply ? "outline" : "default"} onClick={() => setReply(!reply)}>{reply ? "Hide reply" : "Reply"}</Button>}
    </header>
    {thread.error && <div className="p-3"><HistoryError error={thread.error} retry={thread.refresh} /></div>}
    {!page && !thread.error && <p role="status" className="p-6 text-sm text-muted-foreground">Loading conversation…</p>}
    {page && <div ref={panel} className="max-h-[65vh] min-h-72 space-y-3 overflow-y-auto bg-muted/35 p-4">
      {cursor && <div className="text-center"><Button size="sm" variant="outline" disabled={paging} onClick={() => void loadOlder()}>{paging ? "Loading…" : "Load older messages"}</Button></div>}
      {pageError && <HistoryError error={pageError} retry={() => void loadOlder()} />}
      {readError && <p role="status" className="text-sm text-muted-foreground">{readError}</p>}
      {messages.map((item) => <div key={item.id} className={cn("flex", item.direction === "outbound" && "justify-end")}>
        <article className={cn("max-w-[90%] space-y-2 rounded-lg border px-3 py-2 sm:max-w-[76%]", item.direction === "outbound" ? "border-primary/20 bg-primary/10" : "bg-card")}>
          <p className="whitespace-pre-wrap break-words text-sm">{messageText(item)}</p>
          <MessageAttachment connectionId={connectionId} message={item} />
          <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <time dateTime={item.occurred_at}>{formatHistoryTime(item.occurred_at)}</time>
            {item.direction === "outbound" && <span className="capitalize">{item.status}</span>}
          </div>
          {item.status === "failed" && (item.error_description || item.error_code) &&
            <p className="break-words text-xs text-destructive">{item.error_description || item.error_code}</p>}
        </article>
      </div>)}
    </div>}
    {page && !canReply && <p className="border-t p-4 text-sm text-muted-foreground">This contact’s phone number is unavailable. Replies require a phone number.</p>}
    {reply && page && canReply && <div className="border-t p-4">
      <SingleMessageComposer connectionId={connectionId} externalId={externalId} conversation={{ peer, windowOpen }}
        onSend={() => { thread.refresh(); onUpdate(); }} />
    </div>}
  </section>;
}
