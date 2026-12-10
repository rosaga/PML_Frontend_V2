import { inter } from "@/app/fonts/inter";
// @ts-ignore: allow side-effect CSS import in this layout file
import "./signin.css";
import SessionProviderWrapper from '@/components/SessionProviderWrapper';

export const metadata = {
  manifest: "/manifest.json",
};

export const viewport = {
  themeColor: "#0a0a1a",
};

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <SessionProviderWrapper>
          <div>{children}</div>
        </SessionProviderWrapper>
      </body>
    </html>
  );
}
