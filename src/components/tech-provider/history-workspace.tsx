"use client";

import Link from "next/link";
import { Paperclip } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/whatsapp/ui/button";
import { downloadHistory, type HistoryMessage } from "@/lib/tech-provider/history-api";
import { useTechProviderWorkspace } from "./dashboard-shell";
import { TECH_PROVIDER_BASE as BASE } from "./navigation";

export function HistoryWorkspace({ children }: { children: (connectionId: string, externalId: string) => ReactNode }) {
  const { account, accountLoading, accountError, refreshAccount } = useTechProviderWorkspace();
  if (accountLoading) return <p role="status" className="p-6 text-sm">Loading your WhatsApp account…</p>;
  if (accountError) return <HistoryError error={accountError} retry={refreshAccount} />;
  if (!account?.meta_connection_id) {
    return <div className="space-y-3 rounded-lg border bg-card p-6">
      <p>Connect a WhatsApp Business account for this organization to view messages.</p>
      <Button asChild variant="outline"><Link href={`${BASE}/embedded-signup`}>Connect WhatsApp</Link></Button>
    </div>;
  }
  return children(account.meta_connection_id, account.external_id);
}

export function HistoryError({ error, retry }: { error: string; retry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-card p-4 text-sm">
    <span>{error}</span>
    {retry && <Button type="button" size="sm" variant="outline" onClick={retry}>Retry</Button>}
  </div>;
}

export function HistoryDownload({ connectionId, path, filename, children }: {
  connectionId: string; path: string; filename: string; children: ReactNode;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const download = async () => {
    setLoading(true);
    setError("");
    try {
      await downloadHistory(connectionId, path, filename, AbortSignal.timeout(40000));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Download failed.");
    } finally {
      setLoading(false);
    }
  };
  return <div className="space-y-2">
    <Button variant="outline" size="sm" type="button" onClick={() => void download()} disabled={loading}>
      {loading ? "Downloading…" : children}
    </Button>
    {error && <p role="alert" className="max-w-xs text-sm text-destructive">{error}</p>}
  </div>;
}

export function MessageAttachment({ connectionId, message }: { connectionId: string; message: HistoryMessage }) {
  if (message.has_attachment) {
    return <HistoryDownload connectionId={connectionId} path={`/messages/${message.id}/attachment`}
      filename={message.attachment_name || `whatsapp-${message.kind}`}>
      <Paperclip size={14} /> Download attachment
    </HistoryDownload>;
  }
  if (message.attachment_url && /^https?:\/\//i.test(message.attachment_url)) {
    return <Button asChild size="sm" variant="outline">
      <a href={message.attachment_url} target="_blank" rel="noopener noreferrer"><Paperclip size={14} /> Open attachment</a>
    </Button>;
  }
  return null;
}
