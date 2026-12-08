import type { Metadata } from "next";
import { ProsePage } from "@/components/layout/Prose";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { loadPolicy } from "@/lib/policy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Privacy policy", description: "How Kampus Trade handles your information." };

export default async function PrivacyPage() {
  return (
    <ProsePage {...await loadPolicy("privacy")}>
      <section className="space-y-2">
        <h2 className="text-xl font-bold">Contact</h2>
        <p className="leading-relaxed">
          Questions about this policy? Email 
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold underline">
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </section>
    </ProsePage>
  );
}
