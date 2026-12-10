"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/whatsapp/ui/button";
import { Input } from "@/components/whatsapp/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/whatsapp/ui/card";
import { Badge } from "@/components/whatsapp/ui/badge";
import { useToast } from "@/hooks/whatsapp/use-toast";
import { useConfig } from "@/lib/whatsapp/config-context";
import { CheckCircle, Loader2, RefreshCw, Circle, Search } from "lucide-react";

export function ApiConfigSettings() {
  const {
    config, isConfigured, isLoading, isVerifying, isSuperAdmin,
    organizationId, displayPhoneNumber, connectAccount,
  } = useConfig();
  const { toast } = useToast();
  const [overrideOrgId, setOverrideOrgId] = useState("");

  const switchAccount = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (await connectAccount(overrideOrgId, true)) {
      setOverrideOrgId("");
      toast({ title: "Connected", description: "WhatsApp is now using the selected organization." });
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>WhatsApp Connection</CardTitle>
            <CardDescription>
              Automatically configured from your PeakMobile account
            </CardDescription>
          </div>
          <Badge
            variant={isLoading || isVerifying ? "outline" : isConfigured ? "default" : "secondary"}
            className="flex items-center gap-1.5"
          >
            {isLoading || isVerifying ? (
              <><Loader2 className="h-3.5 w-3.5 animate-spin" />{isVerifying ? "Connecting..." : "Loading..."}</>
            ) : isConfigured ? (
              <><CheckCircle className="h-3.5 w-3.5" />Connected</>
            ) : (
              <><Circle className="h-3.5 w-3.5" />Not Connected</>
            )}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {!isConfigured && !isVerifying && (
          <p className="text-sm text-muted-foreground">
            Your WhatsApp account will be configured automatically when you open this app from PeakMobile. If you are seeing this, please return to PeakMobile and reopen the app from there.
          </p>
        )}

        {isConfigured && (
          <div className="rounded-lg border border-border bg-muted/30 p-4 space-y-3">
            <h4 className="text-sm font-medium flex items-center gap-2">
              <CheckCircle className="h-4 w-4 text-primary" />
              Account Details
            </h4>
            <div className="grid gap-3 text-sm">
              {organizationId && (
                <div className="flex flex-col gap-1">
                  <span className="text-muted-foreground text-xs">Organization ID</span>
                  <span className="font-mono text-xs break-all">{organizationId}</span>
                </div>
              )}
              {displayPhoneNumber && (
                <div className="flex flex-col gap-1">
                  <span className="text-muted-foreground text-xs">WhatsApp Number</span>
                  <span className="font-mono text-xs">{displayPhoneNumber}</span>
                </div>
              )}
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground text-xs">WABA ID</span>
                <span className="font-mono text-xs">{config.wabaId}</span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="text-muted-foreground text-xs">Phone Number ID</span>
                <span className="font-mono text-xs">{config.phoneNumberId}</span>
              </div>
            </div>
          </div>
        )}

        {isSuperAdmin && (
          <div className="flex gap-3">
            <Button
              variant="outline"
              onClick={() => void connectAccount(organizationId)}
              disabled={isVerifying || !organizationId}
              className="flex items-center gap-2"
            >
              {isVerifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {isVerifying ? "Connecting..." : "Re-verify Connection"}
            </Button>
          </div>
        )}

        {isSuperAdmin && (
          <form onSubmit={switchAccount} className="pt-4 border-t border-border space-y-3">
            <div>
              <h4 className="text-sm font-medium text-foreground">Switch Organisation Account</h4>
              <p className="text-xs text-muted-foreground mt-1">
                Enter an organization ID to use it across Bulk WhatsApp.
              </p>
            </div>
            <div className="flex gap-2">
              <Input
                aria-label="Organization ID"
                placeholder="Paste organization ID"
                value={overrideOrgId}
                onChange={(e) => setOverrideOrgId(e.target.value)}
                className="font-mono text-sm"
              />
              <Button
                type="submit"
                disabled={isVerifying || !overrideOrgId.trim()}
                className="flex items-center gap-2 shrink-0"
              >
                {isVerifying ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                {isVerifying ? "Verifying..." : "Verify & Apply"}
              </Button>
            </div>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
