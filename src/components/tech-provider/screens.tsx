"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ContactsScreen, TagsScreen } from "./contact-screens";
import { GroupsScreen } from "./group-screens";
import { InboxScreen } from "./inbox-screen";
import { MessageReports } from "./message-reports";
import {
  ArrowRight,
  MessageSquare, Plus, Send, Settings,
  Wallet, Zap,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/whatsapp/ui/card";
import { Button } from "@/components/whatsapp/ui/button";
import { Badge } from "@/components/whatsapp/ui/badge";
import { Input } from "@/components/whatsapp/ui/input";
import { Textarea } from "@/components/whatsapp/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/whatsapp/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/whatsapp/ui/dialog";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/whatsapp/ui/accordion";
import { TechProviderHeader, useTechProviderWorkspace } from "./dashboard-shell";
import { quickstartFeatures, TECH_PROVIDER_BASE as BASE } from "./navigation";
import { EmptyTable, Field, PendingButton, PreviewNotice } from "./preview-ui";
import { TemplatesScreen } from "./templates-screen";
import { AccountDetails } from "./account-details";
import { AnalyticsScreen } from "./analytics-screen";
import { MessageComposer } from "./message-composer";
import { CampaignsScreen } from "./campaign-screens";
import { AutomationsLayout } from "@/components/whatsapp/automations/automations-layout";
import { ReportingLayout } from "@/components/whatsapp/automations/reporting-layout";
import { Toaster } from "@/components/whatsapp/ui/toaster";
import { MetaFlowsWorkspace } from "@/components/whatsapp/meta-flows/meta-flows-workspace";

function Page({ title, description, children, live = false }: { title: string; description: string; children: ReactNode; live?: boolean }) {
  return <><TechProviderHeader title={title} description={description} /><div className="space-y-6 p-4 sm:p-6">{!live && <PreviewNotice />}{children}</div></>;
}

function Quickstart() {
  const { connected, accountLoading, accountError, refreshAccount } = useTechProviderWorkspace();
  const connectionTitle = accountLoading ? "Checking WhatsApp account" : accountError ? "Could not load WhatsApp account" : connected ? "WhatsApp Connected" : "Connect WhatsApp Business";
  const connectionDescription = accountLoading ? "Loading details for your selected organization." : accountError || (connected ? "Your WhatsApp Business account is connected. Explore your Tech Provider workspace below." : "Connect your business directly through Meta embedded signup.");
  return <Page title="Dashboard" description="WhatsApp Business Messaging Platform" live>
    <Card className="border-warning/50 bg-warning/5"><CardContent className="flex flex-wrap items-center gap-4">
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-warning/20"><Settings className="h-5 w-5 text-warning" /></div>
      <div className="min-w-0 flex-1"><h3 className="font-medium">{connectionTitle}</h3><p className="mt-1 text-sm text-muted-foreground">{connectionDescription}</p></div>
      {!accountLoading && (accountError ? <Button variant="outline" onClick={refreshAccount}>Retry account details</Button> : <Link href={`${BASE}/${connected ? "settings/account" : "embedded-signup"}`} className="inline-flex items-center gap-1 text-sm font-medium text-primary">{connected ? "View Connection" : "Connect Now"}<ArrowRight className="h-4 w-4" /></Link>)}
    </CardContent></Card>
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{quickstartFeatures.map((feature) => <Link key={feature.path} href={`${BASE}/${feature.path}`}><Card className="h-full transition-all hover:border-primary/50 hover:shadow-md"><CardHeader><div className={`flex h-12 w-12 items-center justify-center rounded-lg ${feature.color}`}><feature.icon className="h-6 w-6" /></div><CardTitle className="mt-4">{feature.name}</CardTitle><CardDescription>{feature.description}</CardDescription></CardHeader><CardContent><span className="flex items-center text-sm text-primary">{feature.path === "embedded-signup" ? "Connect" : "Open"}<ArrowRight className="ml-1 h-4 w-4" /></span></CardContent></Card></Link>)}</div>
    <div role="note" className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">Use Send Message for single or bulk sends, or open Campaigns to schedule and track delivery.</div>
    <Accordion type="single" collapsible defaultValue="getting-started"><AccordionItem value="getting-started"><AccordionTrigger>Getting Started with WhatsApp</AccordionTrigger><AccordionContent className="space-y-4">
      <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-800"><h4 className="font-semibold">Prerequisites</h4><p>You need administrator access to the Meta business portfolio and a phone number eligible for the signup flow.</p></div>
      <ol className="space-y-3">{["Open Embedded Signup and sign in to Meta.", "Select your existing business portfolio, then create or select a WhatsApp Business Account.", "Complete phone verification and finish Meta signup.", "Explore templates, messages, contacts, and automations as the remaining features become available."].map((step, index) => <li key={step} className="flex items-start gap-3 text-sm"><span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-medium text-primary-foreground">{index + 1}</span><span className="text-muted-foreground">{step}</span></li>)}</ol>
    </AccordionContent></AccordionItem></Accordion>
  </Page>;
}

function MetaFlows() {
  const { organizationId } = useTechProviderWorkspace();

  return (
    <Page title="Meta Flows & Catalogues" description="Create and manage your WhatsApp Meta Flows and catalogues" live>
      <MetaFlowsWorkspace organizationId={organizationId} basePath={`${BASE}/meta-flows`} />
      <Toaster />
    </Page>
  );
}

function ChatbotScreen({ reporting = false }: { reporting?: boolean }) {
  const { organizationId } = useTechProviderWorkspace();

  if (reporting) {
    return <ReportingLayout Header={TechProviderHeader} organizationExternalId={organizationId} scopeContactsToOrganization />;
  }

  return (
    <>
      <AutomationsLayout Header={TechProviderHeader} organizationExternalId={organizationId} />
      <Toaster />
    </>
  );
}


function WebhookSettings() {
  const [headers, setHeaders] = useState<number[]>([]);
  return <div className="max-w-3xl space-y-6"><Card><CardHeader><CardTitle>Configure Webhook</CardTitle><CardDescription>Receive updates for your WhatsApp messages</CardDescription></CardHeader><CardContent className="space-y-5"><Field label="Webhook URL"><Input type="url" aria-label="Webhook URL" placeholder="https://your-domain.com/webhook" /></Field><div className="flex items-center justify-between gap-3"><h3 className="text-sm font-medium">Custom Headers</h3><Button variant="outline" size="sm" onClick={() => setHeaders((previous) => [...previous, (previous.at(-1) ?? 0) + 1])}><Plus className="h-4 w-4" />Add Header</Button></div>{headers.map((id) => <div key={id} className="flex gap-2"><Input aria-label={`Header ${id} name`} placeholder="Header Name" /><Input aria-label={`Header ${id} value`} placeholder="Header Value" /><Button variant="ghost" onClick={() => setHeaders((previous) => previous.filter((item) => item !== id))} aria-label={`Remove header ${id}`}>Remove</Button></div>)}<PendingButton>Save Webhook</PendingButton></CardContent></Card><Card><CardHeader><CardTitle>Webhook Events</CardTitle></CardHeader><CardContent className="space-y-3">{["Incoming messages", "Message status updates", "Template status updates", "Account updates"].map((event) => <div key={event} className="flex justify-between gap-3 border-b pb-3 text-sm"><span>{event}</span><Badge variant="outline">Coming soon</Badge></div>)}</CardContent></Card></div>;
}

function AccountSettings() {
  return <div className="max-w-2xl space-y-6"><AccountDetails /><PreviewNotice /><Card><CardHeader><CardTitle>Business Information</CardTitle><CardDescription>Manage your WhatsApp business profile</CardDescription></CardHeader><CardContent className="space-y-5"><Field label="Business Name"><Input aria-label="Business Name" placeholder="Enter business name" /></Field><Field label="About"><Input aria-label="Business About" placeholder="A short introduction to your business" /></Field><Field label="Description"><Textarea aria-label="Business Description" placeholder="Describe your business" /></Field><Field label="Business Email"><Input type="email" aria-label="Business Email" placeholder="hello@example.com" /></Field><Field label="Website"><Input type="url" aria-label="Business Website" placeholder="https://example.com" /></Field><PendingButton>Save Changes</PendingButton></CardContent></Card>
    <Card><CardHeader><CardTitle>WhatsApp Connection</CardTitle><CardDescription>Connect directly to Meta using embedded signup</CardDescription></CardHeader><CardContent className="space-y-4"><p className="text-sm text-muted-foreground">Connect your business portfolio, WhatsApp Business Account, and phone number through Meta.</p><Button asChild><Link href={`${BASE}/embedded-signup`}>Open Embedded Signup<ArrowRight className="h-4 w-4" /></Link></Button></CardContent></Card>
  </div>;
}

function TopUps() {
  const [open, setOpen] = useState(false);
  return <Page title="Top Ups" description="Manage your WhatsApp balance and payment history">
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4"><Card className="border-l-4 border-l-green-500"><CardHeader><CardDescription>Available Balance</CardDescription><CardTitle className="text-3xl">—</CardTitle></CardHeader><CardContent><Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Top Up</Button></CardContent></Card>{["Marketing", "Utility", "Authentication"].map((category) => <Card key={category}><CardHeader><CardDescription>{category} Messages</CardDescription><CardTitle className="text-3xl">—</CardTitle></CardHeader><CardContent className="text-xs text-muted-foreground">Usage will appear once connected.</CardContent></Card>)}</div>
    <h2 className="font-semibold">Top Up History</h2><EmptyTable columns={["Amount", "Status", "Transaction ID", "Phone Number", "Date"]} title="No top ups yet" icon={Wallet} />
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Top Up Balance</DialogTitle><DialogDescription>Payments are coming soon. No payment will be requested.</DialogDescription></DialogHeader><Field label="Amount (KES)"><Input aria-label="Top up amount" type="number" min={1} placeholder="Enter amount" /></Field><Field label="M-Pesa Phone Number"><Input aria-label="M-Pesa Phone Number" placeholder="254712345678" /></Field><div className="flex justify-end gap-3"><Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button><PendingButton>Pay with M-Pesa</PendingButton></div></DialogContent></Dialog>
  </Page>;
}

export function TechProviderScreen({ page, initialTab, campaignId, campaignStart }: { page: string; initialTab?: string; campaignId?: string; campaignStart?: string }) {
  switch (page) {
    case "quickstart": return <Quickstart />;
    case "dashboard": return <AnalyticsScreen campaignId={campaignId} campaignStart={campaignStart} />;
    case "inbox": case "recipients": return <InboxScreen />;
    case "templates": return <TemplatesScreen />;
    case "send": case "bulk": return <Page title="Send Messages" description="Send WhatsApp text, attachments, or approved templates" live><MessageComposer initialTab={page === "bulk" ? "bulk" : initialTab} /></Page>;
    case "campaigns": return <CampaignsScreen />;
    case "meta-flows": return <MetaFlows />;
    case "messages": return <MessageReports campaignId={campaignId} />;
    case "contacts": return <ContactsScreen />;
    case "tags": return <TagsScreen />;
    case "groups": return <GroupsScreen />;
    case "automations": return <ChatbotScreen />;
    case "automations/reporting": return <ChatbotScreen reporting />;
    case "settings/topups": return <TopUps />;
    case "webhook": return <Page title="Webhook Configuration" description="Configure webhook notifications for your WhatsApp account"><WebhookSettings /></Page>;
    case "settings": return <Page title="Settings" description="Manage your account and WhatsApp preferences" live><Tabs defaultValue="account"><TabsList className="mb-6"><TabsTrigger value="account">Account</TabsTrigger><TabsTrigger value="webhook">Webhooks</TabsTrigger></TabsList><TabsContent value="account"><AccountSettings /></TabsContent><TabsContent value="webhook" className="space-y-6"><PreviewNotice /><WebhookSettings /></TabsContent></Tabs></Page>;
    case "user": case "settings/account": return <Page title="Account Settings" description="Configure your WhatsApp account and business profile" live><AccountSettings /></Page>;
    default: return null;
  }
}
