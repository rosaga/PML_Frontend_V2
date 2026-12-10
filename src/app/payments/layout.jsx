import { inter } from "@/app/fonts/inter";
import "../globals.css";
import SessionProviderWrapper from "@/components/SessionProviderWrapper";

export const metadata = { title: "Payment status | Peak Mobile" };

export default function PaymentsLayout({ children }) {
  return <html lang="en"><body className={inter.className}><SessionProviderWrapper>{children}</SessionProviderWrapper></body></html>;
}
