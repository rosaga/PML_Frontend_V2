import { fetchMessageList } from "@/lib/whatsapp/message-list-api";
import { loadNames } from "@/lib/whatsapp/name-cache";

export interface Recipient {
  mobile_no: string;
  name: string;
  message_count: number;
  last_message_date: string;
  last_message?: string;
  has_unread: boolean;
  unread_message_ids: number[];
}

export interface ConversationsCache {
  conversations: Recipient[];
  newestMessageAt: string;
  cachedAt: number;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

/** How far back the inbox re-checks read status against the server. */
export const READ_SYNC_DAYS = 14;

export function cacheKey(orgId: string) {
  return `inbox-conversations-v2-${orgId}`;
}

export function readCache(orgId: string): ConversationsCache | null {
  try {
    const raw = localStorage.getItem(cacheKey(orgId));
    if (!raw) return null;
    const c = JSON.parse(raw) as ConversationsCache;
    if (Date.now() - c.cachedAt > CACHE_TTL_MS) return null;
    return c;
  } catch { return null; }
}

export function writeCache(orgId: string, data: ConversationsCache) {
  try { localStorage.setItem(cacheKey(orgId), JSON.stringify(data)); } catch { /* storage quota */ }
}

// Mutates map in place, returns updated newestAt
export function applyMessages(
  map: Map<string, Recipient>,
  msgs: any[],
  newestAt: string,
): string {
  for (const msg of msgs) {
    const no: string = msg.mobile_no;
    if (!no) continue;
    const msgDate: string = msg.created_at || msg.updated_at || "";
    if (msgDate > newestAt) newestAt = msgDate;
    const isUnread = msg.direction === "INBOUND" && !msg.read_at;

    if (!map.has(no)) {
      map.set(no, {
        mobile_no: no,
        name: "",
        message_count: 1,
        last_message_date: msgDate,
        last_message: msg.content || `[${msg.type}]`,
        has_unread: isUnread,
        unread_message_ids: isUnread ? [msg.id] : [],
      });
    } else {
      const e = map.get(no)!;
      e.message_count++;
      if (msgDate > e.last_message_date) {
        e.last_message_date = msgDate;
        e.last_message = msg.content || `[${msg.type}]`;
      }
      if (isUnread && !e.unread_message_ids.includes(msg.id)) {
        e.has_unread = true;
        e.unread_message_ids.push(msg.id);
      } else if (!isUnread) {
        // Message now has read_at set — remove it from the unread list
        const idx = e.unread_message_ids.indexOf(msg.id);
        if (idx !== -1) {
          e.unread_message_ids.splice(idx, 1);
          if (e.unread_message_ids.length === 0) e.has_unread = false;
        }
      }
    }
  }
  return newestAt;
}

/**
 * Sets each conversation's unread messages from the server's answer for the
 * recent window. The incremental update only fetches messages NEWER than the
 * cache, so a conversation read on another computer would otherwise stay
 * "unread" here. Unread ids older than the window are left as they were.
 * Mutates map in place; returns true when anything changed.
 */
export function reconcileUnread(map: Map<string, Recipient>, inbound: any[]): boolean {
  const inWindow = new Set<number>();
  const unreadByNumber = new Map<string, number[]>();
  for (const msg of inbound) {
    if (msg.direction !== "INBOUND" || !msg.mobile_no) continue;
    inWindow.add(msg.id);
    if (!msg.read_at) {
      unreadByNumber.set(msg.mobile_no, [...(unreadByNumber.get(msg.mobile_no) ?? []), msg.id]);
    }
  }
  let changed = false;
  // forEach, not for...of: the project's TypeScript target cannot iterate a Map directly.
  map.forEach((conversation, number) => {
    const older = conversation.unread_message_ids.filter((id) => !inWindow.has(id));
    const merged = older.concat(unreadByNumber.get(number) ?? []);
    const ids = merged.filter((id, index) => merged.indexOf(id) === index);
    const same =
      ids.length === conversation.unread_message_ids.length &&
      ids.every((id) => conversation.unread_message_ids.includes(id));
    if (!same) {
      changed = true;
      map.set(number, { ...conversation, unread_message_ids: ids, has_unread: ids.length > 0 });
    }
  });
  return changed;
}

export function sortedConversations(map: Map<string, Recipient>): Recipient[] {
  return Array.from(map.values()).sort(
    (a, b) => new Date(b.last_message_date).getTime() - new Date(a.last_message_date).getTime(),
  );
}

export function hydrateNamesFromCache(list: Recipient[], orgId: string): Recipient[] {
  const nameCache = loadNames(orgId);
  return list.map((r) => {
    const c = nameCache[r.mobile_no];
    if (r.name && !c?.maybe) return r;
    if (!c) return r;
    const raw = [c.firstName, c.lastName].filter(Boolean).join(" ");
    if (!raw) return r;
    return { ...r, name: raw };
  });
}

export async function fetchInboxMessages(
  orgId: string,
  extra: Record<string, string> = {},
): Promise<any[]> {
  const params = new URLSearchParams({
    page: "1",
    size: "5000",
    orderby: "created_at DESC",
    ...extra,
  });
  const res = await fetchMessageList(`/api/whatsapp/whatsapp-internal/messages/list?${params}`, {
    headers: { "x-organization-id": orgId },
    cache: "no-store",
  });
  const data = await res.json();
  return Array.isArray(data?.data) ? data.data : [];
}

/**
 * Customer (inbound) messages from the last `days` days, with their current
 * read status. Returns null when the server cannot answer, so callers keep
 * what they show instead of clearing it.
 */
export async function fetchRecentInbound(orgId: string, days = READ_SYNC_DAYS): Promise<any[] | null> {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  const params = new URLSearchParams({
    page: "1",
    size: "5000",
    orderby: "created_at DESC",
    ilike__direction: "INBOUND",
    gte__created_at: since,
  });
  try {
    const res = await fetchMessageList(`/api/whatsapp/whatsapp-internal/messages/list?${params}`, {
      headers: { "x-organization-id": orgId },
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.data) ? data.data : null;
  } catch {
    return null;
  }
}