'use client';

import { inter } from "@/app/fonts/inter";
import SessionProviderWrapper from '@/components/SessionProviderWrapper';
import TermsUpdateBanner from "@/components/terms-update-banner/terms-update-banner";
import "./miniapp.css";
import "../globals.css";

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <SessionProviderWrapper>
          <TermsUpdateBanner />
          {children}
        </SessionProviderWrapper>
      </body>
    </html>
  );
}
