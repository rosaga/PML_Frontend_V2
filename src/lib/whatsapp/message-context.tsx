"use client";

import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import { countUnreadMessages, fetchInboxConversations } from "./inbox-conversations";

interface MessageContextType {
  hasNewMessage: boolean;
  setHasNewMessage: (value: boolean) => void;
  unreadCount: number;
  setUnreadCount: (value: number) => void;
  pollUnread: (organizationId: string, signal: AbortSignal) => Promise<void>;
}

const MessageContext = createContext<MessageContextType | undefined>(undefined);

export function MessageProvider({ children }: { children: ReactNode }) {
  const [hasNewMessage, setHasNewMessage] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const pollUnread = useCallback(async (organizationId: string, signal: AbortSignal) => {
    try {
      const conversations = await fetchInboxConversations(organizationId, signal);
      if (!signal.aborted) setUnreadCount(countUnreadMessages(conversations));
    } catch {
      // Retain the displayed count until the next successful poll.
    }
  }, []);

  return (
    <MessageContext.Provider value={{ hasNewMessage, setHasNewMessage, unreadCount, setUnreadCount, pollUnread }}>
      {children}
    </MessageContext.Provider>
  );
}

export function useMessageNotification() {
  const context = useContext(MessageContext);
  if (!context) throw new Error("useMessageNotification must be used within MessageProvider");
  return context;
}
