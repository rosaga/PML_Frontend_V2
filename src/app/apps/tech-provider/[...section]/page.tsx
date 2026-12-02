import { notFound } from "next/navigation";
import { TechProviderScreen } from "@/components/tech-provider/screens";
import { previewRoutes, resolveDetailRoute } from "@/components/tech-provider/navigation";
import { TechProviderDetailScreen } from "@/components/tech-provider/detail-screens";

export default function TechProviderFeaturePage({ params, searchParams }: {
  params: { section: string[] };
  searchParams: { tab?: string; campaign_id?: string; campaign_start?: string; flowName?: string | string[]; flowId?: string | string[] };
}) {
  const page = params.section.join("/");
  const detail = resolveDetailRoute(params.section);
  if (detail?.kind === "submissions") {
    return (
      <TechProviderDetailScreen
        key={page}
        kind={detail.kind}
        id={detail.id}
        flowName={typeof searchParams.flowName === "string" ? searchParams.flowName : undefined}
        metaFlowId={typeof searchParams.flowId === "string" ? searchParams.flowId : undefined}
      />
    );
  }
  if (detail) return <TechProviderDetailScreen key={page} kind={detail.kind} id={detail.id} />;
  if (!previewRoutes.includes(page)) notFound();
  const campaignId = typeof searchParams.campaign_id === "string" && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(searchParams.campaign_id)
    ? searchParams.campaign_id.toLowerCase() : undefined;
  const campaignStart = campaignId && typeof searchParams.campaign_start === "string" ? searchParams.campaign_start : undefined;
  return <TechProviderScreen key={`${page}:${searchParams.tab || ""}:${campaignId || ""}`} page={page} initialTab={searchParams.tab} campaignId={campaignId} campaignStart={campaignStart} />;
}
