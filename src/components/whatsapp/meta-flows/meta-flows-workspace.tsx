"use client";

import { useState } from "react";
import { Button } from "@/components/whatsapp/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/whatsapp/ui/tabs";
import type { MetaFlow } from "@/lib/whatsapp/meta-flows-api";
import { ArrowLeft, Plus } from "lucide-react";
import { MetaFlowForm } from "./meta-flow-form";
import { MetaFlowList } from "./meta-flow-list";

export function MetaFlowsWorkspace({ organizationId, organizationLoading = false, basePath }: {
  organizationId: string;
  organizationLoading?: boolean;
  basePath: string;
}) {
  const [creating, setCreating] = useState(false);
  const [assetType, setAssetType] = useState<MetaFlow["type"]>("META_FLOW");

  if (creating) {
    return (
      <>
        <Button variant="ghost" className="mb-4" onClick={() => setCreating(false)}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to {assetType === "CATALOGUE" ? "Catalogues" : "Meta Flows"}
        </Button>
        <MetaFlowForm
          organizationId={organizationId}
          organizationLoading={organizationLoading}
          initialType={assetType}
          onSuccess={(type) => {
            setAssetType(type);
            setCreating(false);
          }}
        />
      </>
    );
  }

  return (
    <Tabs value={assetType} onValueChange={(value) => setAssetType(value as MetaFlow["type"])}>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <TabsList>
          <TabsTrigger value="META_FLOW">Meta Flows</TabsTrigger>
          <TabsTrigger value="CATALOGUE">Catalogues</TabsTrigger>
        </TabsList>
        <Button onClick={() => setCreating(true)}>
          <Plus className="mr-2 h-4 w-4" />
          New Item
        </Button>
      </div>
      <TabsContent value="META_FLOW">
        <MetaFlowList organizationId={organizationId} organizationLoading={organizationLoading} basePath={basePath} type="META_FLOW" />
      </TabsContent>
      <TabsContent value="CATALOGUE">
        <MetaFlowList organizationId={organizationId} organizationLoading={organizationLoading} basePath={basePath} type="CATALOGUE" />
      </TabsContent>
    </Tabs>
  );
}
