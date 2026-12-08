import type { Metadata } from "next";
import { ProsePage } from "@/components/layout/Prose";
import { SUPPORT_EMAIL } from "@/lib/contact";
import { loadPolicy } from "@/lib/policy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Terms of use", description: "How Kampus Trade works for buyers and sellers." };

export default async function TermsPage() {
  return (
    <ProsePage {...await loadPolicy("terms")}>
      <section className="space-y-2">
        <h2 className="text-xl font-bold">Contact</h2>
        <p className="leading-relaxed">
          Questions about this agreement? Email 
          <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold underline">
            {SUPPORT_EMAIL}
          </a>
          .
        </p>
      </section>
    </ProsePage>
  );
}
