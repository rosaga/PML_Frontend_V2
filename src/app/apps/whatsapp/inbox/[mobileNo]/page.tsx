"use client";

import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from "react";
import { fetchMessageList } from "@/lib/whatsapp/message-list-api";
import { useParams, useRouter } from "next/navigation";
import { useConfig } from "@/lib/whatsapp/config-context";
import { getSendFeedback, sendMessage } from "@/lib/whatsapp/peakdata-messages-api";
import type { MessagePayload } from "@/lib/whatsapp/whatsapp-api";
import { DashboardLayout } from "@/components/whatsapp/dashboard/layout";
import { Card } from "@/components/whatsapp/ui/card";
import { Input } from "@/components/whatsapp/ui/input";
import { Button } from "@/components/whatsapp/ui/button";
import { Badge } from "@/components/whatsapp/ui/badge";
import { Textarea } from "@/components/whatsapp/ui/textarea";
import { ArrowLeft, Send, Phone, CheckCheck, Check, CircleAlert, Search, Tag as TagIcon, User, Paperclip, ImageIcon, FileText, X, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/whatsapp/use-toast";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
} from "@/components/whatsapp/ui/alert-dialog";
import { useTags } from "@/lib/whatsapp/tags-context";
import { useMessageNotification } from "@/lib/whatsapp/message-context";
import { persistNames, loadNames } from "@/lib/whatsapp/name-cache";
import { getCatalogueOrder } from "@/lib/whatsapp/catalogue-order";
import { CatalogueOrderCard } from "@/components/whatsapp/messages/catalogue-order-card";
import {
  type Recipient,
  readCache,
  writeCache,
  applyMessages,
  sortedConversations,
  hydrateNamesFromCache,
  fetchInboxMessages,
  fetchRecentInbound,
  reconcileUnread,
} from "@/lib/whatsapp/inbox-cache";

interface Message {
  id: string;
  mobile_no: string;
  direction: string;
  type: string;
  category: string;
  status: string;
  error_description?: string | null;
  template_name?: string;
  content?: string;
  metadata?: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
  read_at?: string;
}

// TODO: replace with your real handler for expired/invalid PML auth tokens
function signalPmlUnauthorized() {
  console.warn("PML auth token appears invalid (401) — wire up a real handler here.");
}

type ReadFilter = "all" | "unread" | "read";

// How close to the bottom (px) still counts as "reading the latest messages".
const NEAR_BOTTOM_PX = 150;

// Safe decode — Next.js already decodes route params, and a stray "%" would
// otherwise throw a URIError during render.
function safeDecode(value: string | undefined): string {
  if (!value) return "";
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export default function InboxChatPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { organizationId, organizationExternalId, pmlOrganizationId, isLoading: contextLoading } = useConfig();
  const { refreshUnreadCount } = useMessageNotification();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  const mobileNo = safeDecode(params.mobileNo as string | undefined);
  const { tags, getTagsForContact, addContactToTag, removeContactFromTag } = useTags();
  const contactTags = getTagsForContact(mobileNo);
  const [tagDialogOpen, setTagDialogOpen] = useState(false);
  const [sidebarReadFilter, setSidebarReadFilter] = useState<ReadFilter>("all");
  const [sidebarPage, setSidebarPage] = useState(1);
  const [sidebarPageSize] = useState(25);
  const sidebarNameFetchedRef = useRef<Set<string>>(new Set());
  const sidebarNewestAtRef = useRef<string>("");

  const [contactName, setContactName] = useState("");
  const [contactNameLoaded, setContactNameLoaded] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [messageError, setMessageError] = useState("");
  const [sending, setSending] = useState(false);
  const [messageText, setMessageText] = useState("");

  // ── Unread count and scrolling for the open conversation ──────────────────
  const [unreadCount, setUnreadCount] = useState(0);
  const messageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  // False until the chat has been scrolled to its latest message once after opening.
  const hasScrolledOnOpenRef = useRef(false);
  // Set after sending, so the reload of the thread lands on the newest message.
  const scrollToLatestRef = useRef(false);
  // Whether the user is reading the bottom of the chat (not scrolled up into history).
  const stickToBottomRef = useRef(true);

  const scrollToLatest = (behavior: ScrollBehavior = "instant" as ScrollBehavior) => {
    messagesEndRef.current?.scrollIntoView({ behavior, block: "end" });
  };

  const patchCacheAsRead = useCallback((targetMobile: string) => {
    if (!organizationId) return;
    const cache = readCache(organizationId);
    if (!cache) return;
    writeCache(organizationId, {
      ...cache,
      conversations: cache.conversations.map((r) =>
        r.mobile_no === targetMobile
          ? { ...r, has_unread: false, unread_message_ids: [] }
          : r
      ),
    });
  }, [organizationId]);

  const [mediaAttachment, setMediaAttachment] = useState<{ type: "image" | "document"; url: string; filename?: string } | null>(null);
  const [mediaUploading, setMediaUploading] = useState(false);
  const [showAttachMenu, setShowAttachMenu] = useState(false);
  const attachMenuRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const documentInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUnreadCount(0);
    hasScrolledOnOpenRef.current = false;
    scrollToLatestRef.current = false;
    stickToBottomRef.current = true;
    messageRefs.current = {};
    // Hydrate name from cache immediately — avoids blank header on contacts already looked up
    if (organizationId) {
      try {
        const cached = loadNames(organizationId);
        if (mobileNo in cached) {
          const c = cached[mobileNo];
          const raw = [c.firstName, c.lastName].filter(Boolean).join(" ");
          setContactName(raw);
          setContactNameLoaded(true);
        } else {
          setContactName("");
          setContactNameLoaded(false);
        }
      } catch {
        setContactName("");
        setContactNameLoaded(false);
      }
    } else {
      setContactName("");
      setContactNameLoaded(false);
    }
    if (!contextLoading && organizationId) fetchMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mobileNo, contextLoading, organizationId, pmlOrganizationId]);

  // Scrolling, WhatsApp-style:
  // - opening a chat lands on the latest message;
  // - after sending, the chat jumps to the newest message;
  // - a message arriving while you read the bottom scrolls into view,
  //   but never while you are scrolled up reading history.
  useLayoutEffect(() => {
    if (loading || messages.length === 0) return;

    if (!hasScrolledOnOpenRef.current || scrollToLatestRef.current) {
      hasScrolledOnOpenRef.current = true;
      scrollToLatestRef.current = false;
      stickToBottomRef.current = true;
      scrollToLatest();
      return;
    }

    if (stickToBottomRef.current) scrollToLatest("smooth");
  }, [messages, loading]);

  // Remember whether the user is at the bottom, so late-loading images and
  // new messages keep the latest message in view only when they are.
  const handleMessagesScroll = () => {
    const el = messagesContainerRef.current;
    if (!el) return;
    stickToBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };

  // An image that finishes loading after the chat opened makes the thread
  // taller; keep the latest message in view if the user was at the bottom.
  const handleMediaLoaded = () => {
    if (stickToBottomRef.current) scrollToLatest();
  };

  // Derive the filtered list — avoids the stale/race condition that existed
  // when it was duplicated in state and clobbered by the poll.
  const filteredRecipients = useMemo(() => {
    if (!searchQuery) return recipients;
    const q = searchQuery.toLowerCase();
    return recipients.filter(
      (r) =>
        r.mobile_no.toLowerCase().includes(q) ||
        (r.name || "").toLowerCase().includes(q)
    );
  }, [searchQuery, recipients]);

  // Reset sidebar to page 1 when filter, search, or page size changes
  useEffect(() => { setSidebarPage(1); }, [sidebarReadFilter, searchQuery, sidebarPageSize]);

  const totalUnreadCount = useMemo(
    () => recipients.reduce((sum, r) => sum + (r.unread_message_ids?.length || 0), 0),
    [recipients],
  );

  // Lazy-load names only for the visible page of sidebar contacts
  const visibleSidebarKeys = useMemo(() => {
    const base =
      sidebarReadFilter === "unread"
        ? filteredRecipients.filter((r) => r.has_unread)
        : sidebarReadFilter === "read"
        ? filteredRecipients.filter((r) => !r.has_unread)
        : filteredRecipients;
    return base
      .slice((sidebarPage - 1) * sidebarPageSize, sidebarPage * sidebarPageSize)
      .map((r) => r.mobile_no)
      .join(",");
  }, [filteredRecipients, sidebarReadFilter, sidebarPage, sidebarPageSize]);

  useEffect(() => {
    if (!pmlOrganizationId || !organizationId) return;
    const authToken = localStorage.getItem("token") ?? "";
    if (!authToken) return;

    const nameCache = loadNames(organizationId);
    const toFetch = visibleSidebarKeys
      .split(",")
      .filter((no) => {
        if (!no || sidebarNameFetchedRef.current.has(no)) return false;
        // Already in name cache (even if empty) — skip the slow API call
        if (no in nameCache) { sidebarNameFetchedRef.current.add(no); return false; }
        return true;
      });
    if (toFetch.length === 0) return;
    toFetch.forEach((no) => sidebarNameFetchedRef.current.add(no));
    toFetch.forEach(async (no) => {
      try {
        const r = await fetch(
          `/api/whatsapp/contacts?organizationId=${encodeURIComponent(pmlOrganizationId)}&mobileNo=${encodeURIComponent(no)}`,
          { headers: { "x-auth-token": authToken } },
        );
        if (r.status === 401) { signalPmlUnauthorized(); return; }

        let firstName = "", lastName = "", maybe = false;
        if (r.ok) {
          const c = await r.json();
          const realFirst = c?.first_name || "";
          const realLast  = c?.last_name  || "";
          if (realFirst || realLast) {
            firstName = realFirst; lastName = realLast;
          } else {
            firstName = c?.metadata?.FIRSTNAME || "";
            lastName  = c?.metadata?.LASTNAME  || "";
            maybe = !!(firstName || lastName);
          }
        }
        const raw = [firstName, lastName].filter(Boolean).join(" ");
        const name = raw;
        if (name) {
          setRecipients((prev) => prev.map((rec) => rec.mobile_no === no ? { ...rec, name } : rec));
          // Only persist when a name was found — empty entries permanently block future retries
          const stored = loadNames(organizationId);
          persistNames(organizationId, { ...stored, [no]: { firstName, lastName, maybe } });
        }
      } catch { /* ignore */ }
    });
  }, [visibleSidebarKeys, pmlOrganizationId, organizationId]);

  // Close attach menu when clicking outside
  useEffect(() => {
    if (!showAttachMenu) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (attachMenuRef.current && !attachMenuRef.current.contains(e.target as Node)) {
        setShowAttachMenu(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [showAttachMenu]);

  // Load sidebar conversations from shared cache (same data as inbox list page)
  const loadSidebarFromCache = useCallback(async () => {
    if (!organizationId) return;

    const cache = readCache(organizationId);
    if (cache && cache.conversations.length > 0) {
      sidebarNewestAtRef.current = cache.newestMessageAt;
      const hydrated = hydrateNamesFromCache(cache.conversations, organizationId);
      setRecipients(hydrated);
      refreshUnreadCount(organizationId);
      // Background: fetch new messages since cache was built
      try {
        const msgs = await fetchInboxMessages(organizationId, { gt__created_at: cache.newestMessageAt });
        if (msgs.length > 0) {
          const map = new Map<string, Recipient>();
          for (const r of hydrated) map.set(r.mobile_no, { ...r });
          const newestAt = applyMessages(map, msgs, sidebarNewestAtRef.current);
          sidebarNewestAtRef.current = newestAt;
          const sorted = hydrateNamesFromCache(sortedConversations(map), organizationId);
          writeCache(organizationId, { conversations: sortedConversations(map), newestMessageAt: newestAt, cachedAt: Date.now() });
          setRecipients(sorted);
          refreshUnreadCount(organizationId);
        }
      } catch (error) {
        // A failed background refresh must not empty the sidebar: keep the
        // conversations shown and report the problem.
        setMessageError(error instanceof Error ? error.message : "Failed to load conversations.");
      }
    } else {
      // No cache — cold load
      const msgs = await fetchInboxMessages(organizationId);
      const map = new Map<string, Recipient>();
      const newestAt = applyMessages(map, msgs, "");
      sidebarNewestAtRef.current = newestAt;
      const sorted = hydrateNamesFromCache(sortedConversations(map), organizationId);
      writeCache(organizationId, { conversations: sorted, newestMessageAt: newestAt, cachedAt: Date.now() });
      setRecipients(sorted);
      refreshUnreadCount(organizationId);
    }
  }, [organizationId, refreshUnreadCount]);

  // ── Read-status sync: correct unread flags changed on other computers.
  //    The conversation open on this screen always stays read. ─────────────
  const syncSidebarReadState = useCallback(async () => {
    if (!organizationId) return;
    const inbound = await fetchRecentInbound(organizationId);
    if (!inbound) return; // server unavailable: keep what is shown
    const cache = readCache(organizationId);
    if (!cache) return;
    const map = new Map<string, Recipient>();
    for (const r of cache.conversations) map.set(r.mobile_no, { ...r });
    let changed = reconcileUnread(map, inbound);
    const open = map.get(mobileNo);
    if (open?.has_unread) {
      map.set(mobileNo, { ...open, has_unread: false, unread_message_ids: [] });
      changed = true;
    }
    if (!changed) return;
    const sorted = sortedConversations(map);
    writeCache(organizationId, { ...cache, conversations: sorted, cachedAt: Date.now() });
    setRecipients(hydrateNamesFromCache(sorted, organizationId));
    refreshUnreadCount(organizationId);
  }, [organizationId, mobileNo, refreshUnreadCount]);

  useEffect(() => {
    if (!contextLoading && organizationId) loadSidebarFromCache().catch((error) => {
      setMessageError(error instanceof Error ? error.message : "Failed to load conversations.");
    });
  }, [contextLoading, organizationId, loadSidebarFromCache]);

  // ── Live polling: keep the conversation sidebar (and badge) fresh while
  // a chat is open, so a new message from someone else shows up without
  // needing to click into their thread or reload the page ─────────────────
  useEffect(() => {
    if (contextLoading || !organizationId) return;
    const interval = setInterval(() => {
      loadSidebarFromCache().catch((error) => {
        setMessageError(error instanceof Error ? error.message : "Failed to load conversations.");
      });
    }, 15000);
    // Read status: shortly after opening (once this chat is marked read),
    // then every minute.
    const firstSync = setTimeout(() => { syncSidebarReadState(); }, 3000);
    const readSync = setInterval(() => { syncSidebarReadState(); }, 60000);
    return () => {
      clearInterval(interval);
      clearTimeout(firstSync);
      clearInterval(readSync);
    };
  }, [contextLoading, organizationId, loadSidebarFromCache, syncSidebarReadState]);

  // `background` reloads the open thread without the "Loading messages..."
  // screen, so the conversation stays visible (used after sending).
  const fetchMessages = async (background = false) => {
    setMessageError("");
    try {
      if (!organizationId) {
        setLoading(false);
        return;
      }

      if (!background) setLoading(true);
      const response = await fetchMessageList(
        `/api/whatsapp/whatsapp-internal/messages/list?eq__mobile_no=${encodeURIComponent(mobileNo)}&page=1&size=200&orderby=created_at DESC`,
        { headers: { "x-organization-id": organizationId }, cache: "no-store" }
      );
      const data = await response.json();

      if (data?.data && Array.isArray(data.data)) {
        const sorted = (data.data as Message[]).sort((a, b) => {
          const at = new Date(a.created_at || a.updated_at || "").getTime();
          const bt = new Date(b.created_at || b.updated_at || "").getTime();
          return at - bt;
        });
        setMessages(sorted);
        setLoading(false); // Show messages immediately — don't wait for contact name

        // Which inbound messages are still unread — drives the header count
        const unreadMsgs = sorted.filter((m) => m.direction === "INBOUND" && !m.read_at);
        setUnreadCount(unreadMsgs.length);

        // Fetch contact name in background — skip if already in name cache
        const authToken = localStorage.getItem("token") ?? "";
        if (authToken && pmlOrganizationId) {
          const nameCache = loadNames(organizationId);
          if (mobileNo in nameCache) {
            // Already looked up previously — use cached result, no API call needed
            setContactNameLoaded(true);
          } else {
            fetch(
              `/api/whatsapp/contacts?organizationId=${encodeURIComponent(pmlOrganizationId)}&mobileNo=${encodeURIComponent(mobileNo)}`,
              { headers: { "x-auth-token": authToken } },
            ).then(async (r) => {
              if (r.status === 401) { signalPmlUnauthorized(); return; }
              let firstName = "", lastName = "", maybe = false;
              if (r.ok) {
                const c = await r.json();
                const realFirst = c?.first_name || "";
                const realLast  = c?.last_name  || "";
                if (realFirst || realLast) {
                  firstName = realFirst; lastName = realLast;
                } else {
                  firstName = c?.metadata?.FIRSTNAME || "";
                  lastName  = c?.metadata?.LASTNAME  || "";
                  maybe = !!(firstName || lastName);
                }
              }
              const raw = [firstName, lastName].filter(Boolean).join(" ");
              if (raw) setContactName(raw);
              // Always persist — marks contact as "already checked" for future navigations
              const stored = loadNames(organizationId);
              persistNames(organizationId, { ...stored, [mobileNo]: { firstName, lastName, maybe } });
            }).catch(() => { /* ignore */ }).finally(() => setContactNameLoaded(true));
          }
        } else {
          setContactNameLoaded(true);
        }

        // Mark unread inbound messages as read
        if (unreadMsgs.length > 0) {
          fetch("/api/whatsapp/whatsapp-internal/messages/read", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message_ids: unreadMsgs.map((m) => m.id) }),
          })
            .then((res) => {
              // Only show the conversation as read when the server recorded it;
              // otherwise this computer would disagree with everyone else's.
              if (!res.ok) return;
              patchCacheAsRead(mobileNo);
              refreshUnreadCount(organizationId);
            })
            .catch(() => { /* ignore */ });
        }
      }
    } catch (error) {
      const description = error instanceof Error ? error.message : "Failed to load messages.";
      setMessageError(description);
      // A failed background reload keeps the conversation on screen.
      if (!background) setMessages([]);
      toast({ title: "Error", description, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: "image" | "document") => {
    const file = e.target.files?.[0];
    if (!file) return;
    setShowAttachMenu(false);
    setMediaUploading(true);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("public_id", `inbox_${type}_${Date.now()}`);
      const res = await fetch("/api/whatsapp/cloudinary/upload", { method: "POST", body: form });
      if (!res.ok) throw new Error((await res.json()).error || "Upload failed");
      const data = await res.json();
      setMediaAttachment({ type, url: data.url, filename: type === "document" ? file.name : undefined });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Upload failed";
      toast({ title: "Upload failed", description: msg, variant: "destructive" });
    } finally {
      setMediaUploading(false);
      if (imageInputRef.current) imageInputRef.current.value = "";
      if (documentInputRef.current) documentInputRef.current.value = "";
    }
  };

  const handleSendMessage = async () => {
    if (!messageText.trim() && !mediaAttachment) return;

    try {
      setSending(true);

      const effectiveOrganizationId = organizationExternalId || organizationId;
      if (contextLoading) {
        throw new Error("Please wait while configuration is loading.");
      }
      if (!effectiveOrganizationId) {
        throw new Error("Organization ID not found. Please configure it in Settings.");
      }
      let payload: MessagePayload;
      if (mediaAttachment) {
        payload = {
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: mobileNo,
          type: mediaAttachment.type,
          [mediaAttachment.type]: {
            link: mediaAttachment.url,
            ...(messageText.trim() ? { caption: messageText.trim() } : {}),
            ...(mediaAttachment.type === "document" && mediaAttachment.filename
              ? { filename: mediaAttachment.filename }
              : {}),
          },
        };
      } else {
        payload = {
          messaging_product: "whatsapp",
          preview_url: false,
          recipient_type: "individual",
          to: mobileNo,
          type: "text",
          text: { body: messageText },
        };
      }

      const result = await sendMessage(effectiveOrganizationId, payload);

<<<<<<< Updated upstream
      if (result.success || result.data?.record_id) {
        void fetchMessages();
        void loadSidebarFromCache().catch((error) => {
          setMessageError(error instanceof Error ? error.message : "Failed to load conversations.");
        });
      }
      if (!result.success) {
=======
      if (result.success) {
        toast({ title: "Message sent", description: "Your message has been sent successfully" });
        setMessageText("");
        setMediaAttachment(null);
        setTimeout(() => {
          // Reload the thread in place and land on the message just sent.
          scrollToLatestRef.current = true;
          fetchMessages(true);
          loadSidebarFromCache();
        }, 1000);
      } else {
>>>>>>> Stashed changes
        throw new Error(result.error || "Failed to send message");
      }

      toast(getSendFeedback(result.data));
      setMessageText("");
      setMediaAttachment(null);
    } catch (error) {
      const msg = error instanceof Error ? error.message : "Failed to send message";
      toast({ title: "Error", description: msg, variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  const formatTime = (dateString?: string) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return "";
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (date.toDateString() === today.toDateString()) return "Today";
    if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
    return date.toLocaleDateString();
  };

  const getStatusIcon = (status: string) => {
    switch (status?.toUpperCase()) {
      case "FAILED": return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-red-700">
          <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Failed to send
        </span>
      );
      case "READ": return <CheckCheck className="h-3 w-3 text-blue-500" />;
      case "DELIVERED": return <CheckCheck className="h-3 w-3 text-gray-500" />;
      case "SENT": return <Check className="h-3 w-3 text-gray-500" />;
      case "QUEUED": return <span className="text-xs text-gray-500">Queued</span>;
      case "UNKNOWN": return <span className="text-xs text-amber-700">Send unconfirmed</span>;
      case "SKIPPED": return <span className="text-xs text-gray-500">Skipped</span>;
      default: return <Check className="h-3 w-3 text-gray-400" />;
    }
  };

  const groupMessagesByDate = (messages: Message[]) => {
    const groups: { [key: string]: Message[] } = {};
    messages.forEach((msg) => {
      const date = formatDate(msg.created_at || msg.updated_at);
      if (!groups[date]) groups[date] = [];
      groups[date].push(msg);
    });
    return groups;
  };

  const messageGroups = groupMessagesByDate(messages);

  const truncateMessage = (text: string, maxLength = 40) => {
    if (text.length <= maxLength) return text;
    return text.substring(0, maxLength) + "...";
  };

  const markSidebarAsRead = async (targetMobile: string) => {
    const r = recipients.find((rec) => rec.mobile_no === targetMobile);
    if (!r?.has_unread || !r.unread_message_ids?.length) return;
    try {
      const res = await fetch("/api/whatsapp/whatsapp-internal/messages/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message_ids: r.unread_message_ids }),
      });
      if (!res.ok) return; // not recorded on the server: keep it unread
      patchCacheAsRead(targetMobile);
      refreshUnreadCount(organizationId);
      setRecipients((prev) =>
        prev.map((rec) =>
          rec.mobile_no === targetMobile ? { ...rec, has_unread: false, unread_message_ids: [] } : rec,
        ),
      );
    } catch {
      /* ignore */
    }
  };

  const sidebarFiltered =
    sidebarReadFilter === "unread"
      ? filteredRecipients.filter((r) => r.has_unread)
      : sidebarReadFilter === "read"
      ? filteredRecipients.filter((r) => !r.has_unread)
      : filteredRecipients;

  const sidebarTotalPages = Math.max(1, Math.ceil(sidebarFiltered.length / sidebarPageSize));
  const displayedRecipients = sidebarFiltered.slice(
    (sidebarPage - 1) * sidebarPageSize,
    sidebarPage * sidebarPageSize,
  );

  return (
    <DashboardLayout>
      {messageError && <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{messageError}</p>}
      <div className="h-[calc(100vh-2rem)] flex">
        {/* Conversations Sidebar */}
        <div className="w-80 bg-white border-r border-gray-200 flex flex-col">
          <div className="p-4 border-b border-gray-200">
            <div className="flex items-center gap-2 mb-3">
              <h2 className="font-semibold text-gray-900">Conversations</h2>
              {totalUnreadCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-xs font-semibold flex items-center justify-center leading-none">
                  {totalUnreadCount > 99 ? "99+" : totalUnreadCount}
                </span>
              )}
            </div>
            <div className="relative mb-3">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                type="text"
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 text-sm"
              />
            </div>
            <div className="flex items-center gap-1.5">
              {(["all", "unread", "read"] as ReadFilter[]).map((f) => {
                const label = f === "all" ? "All" : f === "unread" ? "Unread" : "Read";
                const count =
                  f === "all" ? filteredRecipients.length :
                  f === "unread" ? filteredRecipients.filter((r) => r.has_unread).length :
                  filteredRecipients.filter((r) => !r.has_unread).length;
                return (
                  <button
                    key={f}
                    onClick={() => setSidebarReadFilter(f)}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-medium border transition-colors ${
                      sidebarReadFilter === f
                        ? "bg-primary text-primary-foreground border-primary"
                        : "border-gray-200 text-gray-500 hover:bg-gray-50"
                    }`}
                  >
                    {label}{count > 0 ? ` (${count})` : ""}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto min-h-0">
            {displayedRecipients.map((recipient) => {
              const unreadIds = recipient.unread_message_ids ?? [];
              return (
                <div
                  key={recipient.mobile_no}
                  onClick={() => {
                    markSidebarAsRead(recipient.mobile_no);
                    router.push(`/apps/whatsapp/inbox/${encodeURIComponent(recipient.mobile_no)}`);
                  }}
                  className={`p-4 border-b border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors ${
                    recipient.mobile_no === mobileNo ? "bg-blue-50" : ""
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="relative inline-block shrink-0">
                      <div className="h-10 w-10 rounded-full flex items-center justify-center bg-gray-200">
                        <User className="h-5 w-5 text-gray-500" />
                      </div>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <p className={`text-sm text-gray-900 truncate ${recipient.has_unread ? "font-semibold" : "font-medium"}`}>
                          {recipient.name || recipient.mobile_no}
                        </p>
                        <Badge variant={recipient.has_unread ? "default" : "secondary"} className="text-xs shrink-0">
                          {unreadIds.length}
                        </Badge>
                      </div>
                      {getTagsForContact(recipient.mobile_no).length > 0 && (
                        <div className="flex items-center gap-1 mb-1 flex-wrap">
                          {getTagsForContact(recipient.mobile_no).map((t) => (
                            <span
                              key={t.id}
                              className="px-1.5 rounded-full text-[9px] font-medium text-white leading-4"
                              style={{ backgroundColor: t.color }}
                            >
                              {t.name}
                            </span>
                          ))}
                        </div>
                      )}
                      {recipient.name && (
                        <p className="text-xs text-gray-400 font-mono truncate">{recipient.mobile_no}</p>
                      )}
                      <p className="text-xs text-gray-500 truncate">
                        {recipient.last_message ? truncateMessage(recipient.last_message) : "No messages"}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sidebar pagination */}
          <div className="border-t border-gray-200 p-2 shrink-0 space-y-1.5">
            <div className="flex items-center justify-between">
              <button
                onClick={() => setSidebarPage((p) => Math.max(1, p - 1))}
                disabled={sidebarPage === 1}
                className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-30 transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
              <span className="text-xs text-gray-500">Page {sidebarPage} of {sidebarTotalPages}</span>
              <button
                onClick={() => setSidebarPage((p) => Math.min(sidebarTotalPages, p + 1))}
                disabled={sidebarPage >= sidebarTotalPages}
                className="p-1.5 rounded hover:bg-gray-100 disabled:opacity-30 transition-colors rotate-180"
              >
                <ArrowLeft className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-center text-gray-400">
              {sidebarFiltered.length} conversation{sidebarFiltered.length !== 1 ? "s" : ""}
            </p>
          </div>
        </div>

        {/* Chat Area */}
        <div className="flex-1 flex flex-col">
          {/* Chat Header — clickable to open contact details */}
          <div className="bg-white border-b border-gray-200 p-4 flex items-center gap-4">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <div className="h-10 w-10 rounded-full flex items-center justify-center shrink-0 bg-gray-200">
                <User className="h-5 w-5 text-gray-500" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    onClick={() => router.push(`/apps/whatsapp/contacts/${encodeURIComponent(mobileNo)}`)}
                    className="hover:underline text-left"
                    title="Open contact details"
                  >
                    {!contactNameLoaded ? (
                      <span className="inline-block h-4 w-32 rounded bg-gray-200 animate-pulse" />
                    ) : (
                      <h2 className="font-semibold text-gray-900">{contactName || mobileNo}</h2>
                    )}
                  </button>
                  {contactNameLoaded && contactName && (
                    <span className="text-xs text-gray-400 font-mono">{mobileNo}</span>
                  )}
                  {unreadCount > 0 && (
                    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-xs font-semibold flex items-center justify-center leading-none">
                      {unreadCount > 99 ? "99+" : unreadCount} unread
                    </span>
                  )}
                  {contactTags.map((t) => (
                    <span
                      key={t.id}
                      className="px-2 py-0.5 rounded-full text-xs font-medium text-white"
                      style={{ backgroundColor: t.color }}
                    >
                      {t.name}
                    </span>
                  ))}
                  <button
                    title="Manage tags"
                    onClick={() => setTagDialogOpen(true)}
                    className="p-1 rounded hover:bg-gray-100 transition-colors"
                  >
                    <TagIcon className="h-4 w-4 text-gray-400 hover:text-primary" />
                  </button>
                </div>
                <p className="text-xs text-gray-500">
                  {contactNameLoaded && contactName && <span className="mr-2 font-mono">{mobileNo}</span>}
                  {messages.length} messages
                </p>
              </div>
            </div>
          </div>

          {/* Messages Area */}
          <div
            ref={messagesContainerRef}
            onScroll={handleMessagesScroll}
            className="flex-1 overflow-y-auto bg-gray-50 p-4"
          >
            {loading ? (
              <div className="text-center py-12 text-gray-500">Loading messages...</div>
            ) : messages.length === 0 ? (
              <div className="text-center py-12 text-gray-500">No messages yet. Start the conversation!</div>
            ) : (
              <div className="max-w-4xl mx-auto space-y-4">
                {Object.entries(messageGroups).map(([date, msgs]) => (
                  <div key={date}>
                    <div className="flex items-center justify-center my-4">
                      <Badge variant="secondary" className="text-xs">{date}</Badge>
                    </div>

                    {msgs.map((message) => {
                      const isOutgoing = message.direction === "OUTBOUND";
                      const isFailed = isOutgoing && message.status?.toUpperCase() === "FAILED";
                      const msgType = message.type?.toUpperCase() ?? "";
                      const catalogueOrder = getCatalogueOrder(message.metadata);

                      // PeakData stores outbound attachment URLs in metadata. Older replies embed them in content.
                      const media = isOutgoing && msgType === "MEDIARESPONSE" ? message.metadata : null;
                      const mediaUrl = typeof media?.media_url === "string" && /^https?:\/\//i.test(media.media_url)
                        ? media.media_url
                        : null;
                      const imageUrl = (() => {
                        if (media?.media_type) return media.media_type === "image" ? mediaUrl : null;
                        if (!message.content) return null;
                        if (msgType === "MEDIARESPONSE" || msgType === "IMAGERESPONSE") return message.content;
                        if (msgType === "IMAGE" || message.content.match(/^Image:\s*https?:\/\//i)) {
                          const m = message.content.match(/https?:\/\/\S+/);
                          return m ? m[0] : null;
                        }
                        return null;
                      })();

                      const documentUrl = (() => {
                        if (media?.media_type) return media.media_type === "document" ? mediaUrl : null;
                        if (!message.content || imageUrl) return null;
                        if (msgType === "DOCUMENT" || message.content.match(/^Document:\s*https?:\/\//i)) {
                          const m = message.content.match(/https?:\/\/\S+/);
                          return m ? m[0] : null;
                        }
                        return null;
                      })();

                      return (
                        <div
                          key={message.id}
                          ref={(el) => { messageRefs.current[message.id] = el; }}
                          className={`flex ${isOutgoing ? "justify-end" : "justify-start"} mb-2`}
                        >
                          <div
                            className={`max-w-[70%] rounded-lg overflow-hidden ${
                              isFailed
                                ? "bg-red-50 text-gray-900 border border-red-300"
                                : isOutgoing ? "bg-[#D9FDD3] text-gray-900" : "bg-white text-gray-900 shadow-sm"
                            }`}
                          >
                            {message.template_name && (
                              <p className="text-xs text-gray-500 mb-1 px-4 pt-2">
                                Template: {message.template_name}
                              </p>
                            )}

                            {catalogueOrder ? (
                              <CatalogueOrderCard order={catalogueOrder} />
                            ) : imageUrl ? (
                              <img
                                src={imageUrl}
                                alt="Image"
                                className="max-w-full block rounded-lg"
                                style={{ maxHeight: 300 }}
                                onLoad={handleMediaLoaded}
                              />
                            ) : documentUrl ? (
                              <a
                                href={documentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-3 px-4 py-3 hover:opacity-80 transition-opacity"
                              >
                                <FileText className="h-8 w-8 shrink-0 text-red-500" />
                                <div className="min-w-0">
                                  <p className="text-sm font-medium truncate">
                                    {typeof media?.filename === "string" ? media.filename : "Document"}
                                  </p>
                                  <p className="text-xs text-gray-500">Tap to open</p>
                                </div>
                              </a>
                            ) : (
                              <p className="text-sm whitespace-pre-wrap px-4 py-2">
                                {message.content || `[${message.type}]`}
                              </p>
                            )}

                            {(imageUrl || documentUrl) && typeof media?.caption === "string" && media.caption && (
                              <p className="text-sm whitespace-pre-wrap px-4 py-2">{media.caption}</p>
                            )}

                            {isFailed && message.error_description && (
                              <p className="text-xs text-red-700 break-words px-4 py-1">
                                {message.error_description}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1 px-4 pb-2 mt-1">
                              <span className="text-xs text-gray-500">
                                {formatTime(message.created_at || message.updated_at)}
                              </span>
                              {isOutgoing && getStatusIcon(message.status)}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>

          {/* Input Area */}
          <div className="bg-white border-t border-gray-200 p-4">
            <div className="max-w-4xl mx-auto space-y-2">

              {/* Media preview */}
              {mediaAttachment && (
                <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-2">
                  {mediaAttachment.type === "image" ? (
                    <img src={mediaAttachment.url} alt="Preview" className="h-14 w-14 rounded object-cover shrink-0" />
                  ) : (
                    <FileText className="h-9 w-9 text-red-500 shrink-0" />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-medium text-gray-700 truncate">
                      {mediaAttachment.filename || (mediaAttachment.type === "image" ? "Image" : "Document")}
                    </p>
                    <p className="text-xs text-gray-400 truncate">{mediaAttachment.url}</p>
                  </div>
                  <button onClick={() => setMediaAttachment(null)} className="p-1 rounded hover:bg-gray-200 shrink-0">
                    <X className="h-4 w-4 text-gray-500" />
                  </button>
                </div>
              )}

              <div className="flex items-end gap-2">
                {/* Attachment button */}
                <div className="relative" ref={attachMenuRef}>
                  <button
                    onClick={() => setShowAttachMenu((v) => !v)}
                    disabled={mediaUploading || sending}
                    className="h-[44px] w-[44px] flex items-center justify-center rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-50 transition-colors"
                  >
                    {mediaUploading
                      ? <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
                      : <Paperclip className="h-5 w-5 text-gray-500" />
                    }
                  </button>

                  {showAttachMenu && (
                    <div className="absolute bottom-full left-0 mb-2 bg-white rounded-xl shadow-lg border border-gray-100 p-2 flex flex-col gap-1 min-w-[130px] z-10">
                      <label className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-50 cursor-pointer text-sm text-gray-700">
                        <ImageIcon className="h-4 w-4 text-green-600" />
                        Image
                        <input
                          ref={imageInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/jpg"
                          className="hidden"
                          onChange={(e) => handleFileUpload(e, "image")}
                        />
                      </label>
                      <label className="flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-gray-50 cursor-pointer text-sm text-gray-700">
                        <FileText className="h-4 w-4 text-blue-600" />
                        Document
                        <input
                          ref={documentInputRef}
                          type="file"
                          accept="application/pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                          className="hidden"
                          onChange={(e) => handleFileUpload(e, "document")}
                        />
                      </label>
                    </div>
                  )}
                </div>

                <Textarea
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendMessage();
                    }
                  }}
                  placeholder={mediaAttachment ? "Add a caption (optional)..." : "Type a message..."}
                  disabled={sending}
                  className="flex-1 resize-none min-h-[44px] max-h-[120px]"
                  rows={1}
                />
                <Button
                  onClick={handleSendMessage}
                  disabled={sending || (!messageText.trim() && !mediaAttachment)}
                  className="bg-[#001F3D] hover:bg-[#003366] h-[44px] px-6"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tag management dialog */}
      <AlertDialog open={tagDialogOpen} onOpenChange={setTagDialogOpen}>
        <AlertDialogContent className="max-w-sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Tag contact</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-mono">{mobileNo}</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          {tags.length === 0 ? (
            <p className="text-sm text-muted-foreground py-2">
              No tags yet. Create one from the Tags page first.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2 py-2">
              {tags.map((tag) => {
                const assigned = contactTags.some((t) => t.id === tag.id);
                return (
                  <button
                    key={tag.id}
                    onClick={() => {
                      if (assigned) removeContactFromTag(mobileNo, tag.id);
                      else addContactToTag(mobileNo, tag.id);
                    }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium border-2 transition-all"
                    style={{
                      backgroundColor: assigned ? tag.color : undefined,
                      borderColor: tag.color,
                      color: assigned ? "#fff" : tag.color,
                    }}
                  >
                    {assigned && <span>✓</span>}
                    {tag.name}
                  </button>
                );
              })}
            </div>
          )}
          <div className="flex justify-end pt-2">
            <AlertDialogCancel>Done</AlertDialogCancel>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    </DashboardLayout>
  );
}