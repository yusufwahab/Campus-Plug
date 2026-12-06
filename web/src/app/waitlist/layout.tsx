import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

// A teaser: nothing here may name or describe the product. The site-wide title template, description, app name, web app
// manifest and share card are all replaced, and search engines are told to leave the page out.
export const metadata: Metadata = {
  title: { absolute: "Soon." },
  description: "Soon.",
  applicationName: null,
  manifest: null,
  appleWebApp: null,
  openGraph: { title: "Soon.", description: "Soon.", siteName: "Soon.", type: "website" },
  twitter: { card: "summary", title: "Soon.", description: "Soon." },
  robots: { index: false, follow: false },
  icons: { icon: "/waitlist/icon.svg" },
};

export const viewport: Viewport = { themeColor: "#1B3A2F", width: "device-width", initialScale: 1 };

/** Its own full-screen frame: no header, navigation, footer or links to the rest of the site. */
export default function WaitlistLayout({ children }: { children: ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#1B3A2F] text-[#F4F6F1]">
      {children}
    </div>
  );
}
