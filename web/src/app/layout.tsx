import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { isTeaserOn } from "@/lib/teaser";
import { Providers } from "./providers";
import "./globals.css";

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
// Before launch there is nothing to install: leaving the web app manifest out stops the browser offering "Install" at all.
const installable = !isTeaserOn(process.env.TEASER_MODE);

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: { default: "Kampus Trade - trusted products and services on your campus", template: "%s | Kampus Trade" },
  description: "Discover students selling food, fashion, gadgets and services at UNILAG. Chat, pay safely and review.",
  applicationName: "Kampus Trade",
  ...(installable ? { manifest: "/manifest.webmanifest", appleWebApp: { capable: true, title: "Kampus Trade", statusBarStyle: "default" as const } } : {}),
  openGraph: { siteName: "Kampus Trade", type: "website", locale: "en_NG" },
};

export const viewport: Viewport = { themeColor: "#163A2C", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-lime focus:px-4 focus:py-2">
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
