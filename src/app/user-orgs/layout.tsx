'use client';

import { inter } from "@/app/fonts/inter";
import SessionProviderWrapper from '@/components/SessionProviderWrapper';
import TermsUpdateBanner from "@/components/terms-update-banner/terms-update-banner";
// @ts-ignore: side-effect import of CSS file without type declarations
import "./user-orgs.css";

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <SessionProviderWrapper>
          <div>
            <TermsUpdateBanner />
            {children}
          </div>
        </SessionProviderWrapper>
      </body>
    </html>
  );
}
