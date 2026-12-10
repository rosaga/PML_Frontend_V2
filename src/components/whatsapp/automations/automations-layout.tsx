"use client";

import React, { useState, type ComponentType } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/whatsapp/ui/tabs";
import { FlowsListComponent } from "./flows-list-enhanced";
import { FlowEditor } from "./flow-editor";
import { KeywordManager } from "./keyword-manager";
import type { FlowNode } from "./flow-types";

type AutomationView = "flows" | "editor" | "keywords";

export function AutomationsLayout({
  Header,
  organizationExternalId,
  metaFlowsOrganizationId = organizationExternalId,
}: {
  Header: ComponentType<{ title: string; description?: string }>;
  organizationExternalId: string;
  metaFlowsOrganizationId?: string;
}) {
  const [view, setView] = useState<AutomationView>("flows");
  const [selectedFlowId, setSelectedFlowId] = useState<number | null>(null);
  const [templateNodes, setTemplateNodes] = useState<FlowNode[]>([]);

  const handleTabChange = (value: string) => {
    const nextView = value as AutomationView;
    if (nextView === "flows" || nextView === "editor" || nextView === "keywords") {
      setView(nextView);
    }
  };

  const handleEditFlow = (flowId: number, nodes: FlowNode[] = []) => {
    setSelectedFlowId(flowId);
    setTemplateNodes(nodes);
    setView("editor");
  };

  const handleBackToList = () => {
    setView("flows");
    setSelectedFlowId(null);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        title="Automations"
        description="Create and manage WhatsApp flow automations and triggers"
      />

      <div className="p-6 flex-1">
        {view === "editor" ? (
          <FlowEditor
            organizationExternalId={organizationExternalId}
            metaFlowsOrganizationId={metaFlowsOrganizationId}
            flowId={selectedFlowId ?? undefined}
            onBack={handleBackToList}
            initialTemplateNodes={templateNodes}
          />
        ) : (
          <Tabs
            value={view}
            onValueChange={handleTabChange}
            className="w-full"
          >
            <TabsList className="grid w-full grid-cols-2 mb-6">
              <TabsTrigger value="flows">Flows</TabsTrigger>
              <TabsTrigger value="keywords">Triggers</TabsTrigger>
            </TabsList>

            <TabsContent value="flows" className="space-y-4">
              <FlowsListComponent
                organizationExternalId={organizationExternalId}
                onEditFlow={handleEditFlow}
              />
            </TabsContent>

            <TabsContent value="keywords" className="space-y-4">
              <KeywordManager organizationExternalId={organizationExternalId} />
            </TabsContent>


          </Tabs>
        )}
      </div>
    </div>
  );
}
