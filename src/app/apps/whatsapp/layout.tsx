"use client";

import { Inter } from "next/font/google";
// @ts-ignore Next.js handles CSS imports; TypeScript may not resolve them here.
import "../../globals.css";
import SessionProviderWrapper from "@/components/SessionProviderWrapper";
import { ConfigProvider } from "@/lib/whatsapp/config-context";
import { TagsProvider } from "@/lib/whatsapp/tags-context";
import { WebSocketProvider } from "@/components/whatsapp/websocket-provider";
import { TokenExpiryGuard } from "@/components/whatsapp/token-expiry-guard";
import { Toaster } from "@/components/whatsapp/ui/toaster";
import { SwUpdatePrompt } from "@/components/sw-update-prompt";

const inter = Inter({ subsets: ["latin"] });

export default function WhatsAppLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={`${inter.className} whatsapp-root`}>
        <SessionProviderWrapper>
          <ConfigProvider>
            <TokenExpiryGuard>
              <TagsProvider>
                <WebSocketProvider>
                  {children}
                  <Toaster />
                  <SwUpdatePrompt />
                </WebSocketProvider>
              </TagsProvider>
            </TokenExpiryGuard>
          </ConfigProvider>
        </SessionProviderWrapper>
      </body>
    </html>
  );
}