import { inter } from "@/app/fonts/inter";
// @ts-ignore: allow side-effect CSS import in this layout file
import "./signup.css";

export default function LoginLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className={inter.className}>
        <div>
          {children}
        </div>
      </body>
    </html>
  );
}
