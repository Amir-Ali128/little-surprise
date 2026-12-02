import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource/cormorant-garamond/400.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/400-italic.css";
import "@fontsource/inter/300.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/vazirmatn/arabic-400.css";
import "./globals.css";
import { DOCUMENT_TITLE } from "@/lib/content/public";

export const metadata: Metadata = {
  title: DOCUMENT_TITLE,
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
  icons: { icon: "/favicon.svg" },
  referrer: "no-referrer",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#07070a",
  colorScheme: "dark",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading the request headers opts every page into dynamic rendering, so Next applies
  // the per-request CSP nonce (set by middleware) to its own scripts.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="tr" dir="ltr">
      <body data-nonce-present={nonce ? "1" : "0"}>
        <div className="grain" aria-hidden="true" />
        {children}
      </body>
    </html>
  );
}
