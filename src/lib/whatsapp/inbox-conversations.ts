import { fetchMessageList } from "./message-list-api";

export interface Recipient {
  mobile_no: string;
  name: string;
  message_count: number;
  last_message_date: string;
  last_message?: string;
  has_unread: boolean;
  unread_message_ids: number[];
}

type InboxMessage = {
  id: number;
  mobile_no: string;
  created_at?: string;
  updated_at?: string;
  direction: string;
  read_at?: string;
  content?: string;
  type: string;
};

export async function fetchInboxConversations(organizationId: string, signal?: AbortSignal): Promise<Recipient[]> {
  const params = new URLSearchParams({ page: "1", size: "5000", orderby: "created_at DESC" });
  const res = await fetchMessageList(`/api/whatsapp/whatsapp-internal/messages/list?${params}`, {
    headers: { "x-organization-id": organizationId },
    signal,
  });
  const data = await res.json();
  const messages: InboxMessage[] = Array.isArray(data?.data) ? data.data : [];
  const conversations = new Map<string, Recipient>();

  for (const message of messages) {
    if (!message.mobile_no) continue;
    const date = message.created_at || message.updated_at || "";
    const unread = message.direction === "INBOUND" && !message.read_at;
    const text = message.content || `[${message.type}]`;
    const existing = conversations.get(message.mobile_no);

    if (!existing) {
      conversations.set(message.mobile_no, {
        mobile_no: message.mobile_no,
        name: "",
        message_count: 1,
        last_message_date: date,
        last_message: text,
        has_unread: unread,
        unread_message_ids: unread ? [message.id] : [],
      });
      continue;
    }

    existing.message_count++;
    if (date > existing.last_message_date) {
      existing.last_message_date = date;
      existing.last_message = text;
    }
    if (unread && !existing.unread_message_ids.includes(message.id)) {
      existing.has_unread = true;
      existing.unread_message_ids.push(message.id);
    }
  }

  return Array.from(conversations.values()).sort(
    (a, b) => new Date(b.last_message_date).getTime() - new Date(a.last_message_date).getTime(),
  );
}

export function countUnreadMessages(conversations: Recipient[]) {
  return conversations.reduce((total, conversation) => total + conversation.unread_message_ids.length, 0);
}

export function updateConversationNames(next: Recipient[], current: Recipient[]) {
  const names = new Map(current.map(({ mobile_no, name }) => [mobile_no, name]));
  return next.map((conversation) => ({ ...conversation, name: names.get(conversation.mobile_no) || "" }));
}

export async function markMessagesRead(messageIds: (string | number)[]) {
  const response = await fetch("/api/whatsapp/whatsapp-internal/messages/read", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message_ids: messageIds }),
  });
  if (!response.ok) throw new Error("Failed to mark messages as read.");
}
