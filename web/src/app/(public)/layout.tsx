import type { ReactNode } from "react";
import { PublicShell } from "@/components/layout/PublicShell";
import { Footer } from "@/components/layout/Footer";
import { isTeaserOn } from "@/lib/teaser";

export default function PublicLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicShell installPrompt={!isTeaserOn(process.env.TEASER_MODE)}>
        {children}
        <Footer />
      </PublicShell>
    </>
  );
}
