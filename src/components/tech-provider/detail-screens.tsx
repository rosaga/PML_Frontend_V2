"use client";

import { ContactDetailsScreen } from "./contact-screens";
import { GroupDetailsScreen } from "./group-screens";
import { CampaignDetailsScreen } from "./campaign-screens";
import { InboxScreen } from "./inbox-screen";
import { TechProviderHeader, useTechProviderWorkspace } from "./dashboard-shell";
import { TECH_PROVIDER_BASE as BASE } from "./navigation";
import { MetaFlowSubmissions } from "@/components/whatsapp/meta-flows/meta-flow-submissions";
import { Toaster } from "@/components/whatsapp/ui/toaster";

function SubmissionsScreen({ recordId, flowName, metaFlowId }: { recordId: string; flowName?: string; metaFlowId?: string }) {
  const { organizationId } = useTechProviderWorkspace();

  return (
    <>
      <TechProviderHeader title="Submissions" description="Review submitted responses for this Meta Flow or catalogue" />
      <div className="p-4 sm:p-6">
        <MetaFlowSubmissions
          backHref={`${BASE}/meta-flows`}
          organizationId={organizationId}
          flowId={recordId}
          flowName={flowName}
          metaFlowId={metaFlowId}
        />
      </div>
      <Toaster />
    </>
  );
}

export function TechProviderDetailScreen({ kind, id, flowName, metaFlowId }: { kind: string; id: string; flowName?: string; metaFlowId?: string }) {
  switch (kind) {
    case "conversation": return <InboxScreen peer={id} />;
    case "contact": return <ContactDetailsScreen id={id} />;
    case "group": return <GroupDetailsScreen id={id} />;
    case "campaign": return <CampaignDetailsScreen id={id} />;
    case "submissions": return <SubmissionsScreen recordId={id} flowName={flowName} metaFlowId={metaFlowId} />;
    default: return null;
  }
}
