"use client";

import { useState } from "react";
import Link from "next/link";
import { Send, MessageSquare, Users } from "lucide-react";
import { Card, CardContent } from "@/components/whatsapp/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/whatsapp/ui/tabs";
import { Button } from "@/components/whatsapp/ui/button";
import { useTechProviderWorkspace } from "./dashboard-shell";
import { CampaignComposer } from "./campaign-composer";
import { SingleMessageComposer } from "./single-message-composer";
import { TECH_PROVIDER_BASE } from "./navigation";

export function MessageComposer({ initialTab = "single" }: { initialTab?: string }) {
  const [mode, setMode] = useState(["single", "bulk", "campaigns"].includes(initialTab) ? initialTab : "single");
  const { account, accountLoading, accountError, refreshAccount } = useTechProviderWorkspace();
  let single;
  if (accountLoading) single = <p role="status" className="py-12 text-center text-muted-foreground">Loading WhatsApp account…</p>;
  else if (accountError) single = <div role="alert" className="space-y-3 rounded-lg border p-4 text-sm"><p>{accountError}</p><Button variant="outline" onClick={refreshAccount}>Retry account details</Button></div>;
  else if (!account?.meta_connection_id?.trim()) single = <Card><CardContent className="space-y-4 py-6"><p>Connect WhatsApp Business for this organization before sending messages.</p><Button asChild><Link href={`${TECH_PROVIDER_BASE}/embedded-signup`}>Connect WhatsApp</Link></Button><Button variant="outline" onClick={refreshAccount}>Refresh account details</Button></CardContent></Card>;
  else single = <SingleMessageComposer key={`${account.external_id}:${account.meta_connection_id}`} connectionId={account.meta_connection_id} externalId={account.external_id} />;
  return <Tabs value={mode} onValueChange={setMode}>
    <TabsList className="mb-6 flex h-auto w-fit max-w-full flex-wrap"><TabsTrigger value="single"><Send className="mr-2 h-4 w-4" />Send Single</TabsTrigger><TabsTrigger value="bulk"><MessageSquare className="mr-2 h-4 w-4" />Send Bulk</TabsTrigger><TabsTrigger value="campaigns"><Users className="mr-2 h-4 w-4" />Campaigns</TabsTrigger></TabsList>
    <TabsContent value="single" forceMount hidden={mode !== "single"}>{single}</TabsContent>
    <TabsContent value="campaigns"><CampaignComposer /></TabsContent>
    <TabsContent value="bulk"><CampaignComposer bulk /></TabsContent>
  </Tabs>;
}
