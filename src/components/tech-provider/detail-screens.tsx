"use client";

import Link from "next/link";
import { type ReactNode } from "react";
import { ArrowLeft, ClipboardList } from "lucide-react";
import { Button } from "@/components/whatsapp/ui/button";
import { ContactDetailsScreen } from "./contact-screens";
import { GroupDetailsScreen } from "./group-screens";
import { CampaignDetailsScreen } from "./campaign-screens";
import { InboxScreen } from "./inbox-screen";
import { TechProviderHeader } from "./dashboard-shell";
import { TECH_PROVIDER_BASE as BASE } from "./navigation";
import { EmptyTable, PreviewNotice, SearchToolbar } from "./preview-ui";

function DetailPage({ title, back, children }: { title: string; back: string; children: ReactNode }) {
  return <><TechProviderHeader title={title} description="Tech Provider workspace" /><div className="space-y-6 p-4 sm:p-6"><PreviewNotice /><Button asChild variant="ghost"><Link href={`${BASE}/${back}`}><ArrowLeft className="h-4 w-4" />Back to {back === "meta-flows" ? "Meta Flows" : back.charAt(0).toUpperCase() + back.slice(1)}</Link></Button>{children}</div></>;
}

export function TechProviderDetailScreen({ kind, id }: { kind: string; id: string }) {
  switch (kind) {
    case "conversation": return <InboxScreen peer={id} />;
    case "contact": return <ContactDetailsScreen id={id} />;
    case "group": return <GroupDetailsScreen id={id} />;
    case "campaign": return <CampaignDetailsScreen id={id} />;
    case "submissions": return <DetailPage title="Submissions" back="meta-flows"><SearchToolbar placeholder="Search submissions..." /><EmptyTable columns={["Phone Number", "Response", "Flow Token", "Submitted At"]} title="No submissions yet" icon={ClipboardList} /></DetailPage>;
    default: return null;
  }
}
