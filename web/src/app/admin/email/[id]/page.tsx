"use client";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { DataTable } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/admin/PageHeader";
import { ReasonModal } from "@/components/admin/ReasonModal";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Select } from "@/components/ui/Field";
import type { components } from "@/lib/api-schema";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/campaign";
import { useAction, useApiQuery } from "@/lib/hooks";

type Detail = components["schemas"]["CampaignDetail"];
type Person = components["schemas"]["RecipientRow"];

const PERSON_TONE = { sent: "verified", queued: "pending", failed: "danger", skipped: "neutral" } as const;

export default function CampaignPage() {
  const { id } = useParams<{ id: string }>();
  const [status, setStatus] = useState("");
  const [stop, setStop] = useState(false);
  const detail = useApiQuery<Detail>(["admin-email", id], `/admin/email/campaigns/${id}`, { status });
  const act = useAction([["admin-email"]]);
  const c = detail.data;

  return (
    <>
      <Link href="/admin/email" className="mb-2 inline-flex items-center gap-1 text-sm font-semibold underline">
        <ArrowLeft className="size-4" aria-hidden /> All emails
      </Link>
      <PageHeader title={c?.subject ?? "Email"}>
        {c?.status === "sending" && (
          <Button variant="danger" onClick={() => setStop(true)}>
            Stop sending
          </Button>
        )}
      </PageHeader>
      {detail.isError && <p role="alert" className="text-sm text-danger-fg">{detail.error.message}</p>}
      {c && (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-5">
            {[
              ["Status", <Badge key="s" tone={STATUS_TONE[c.status] ?? "neutral"}>{STATUS_LABEL[c.status] ?? c.status}</Badge>],
              ["People", c.total],
              ["Delivered", c.sent],
              ["Waiting", c.queued],
              ["Failed or skipped", c.failed + c.skipped],
            ].map(([label, value]) => (
              <Card key={String(label)} className="p-4">
                <p className="text-xs font-semibold text-muted">{label}</p>
                <p className="mt-1 text-xl font-extrabold">{value}</p>
              </Card>
            ))}
          </div>
          {c.status === "sending" && (
            <p className="mb-4 text-sm text-muted">Emails are sent a few at a time, so a big list takes a while. You can leave this page; it carries on.</p>
          )}
          <Card className="mb-4 p-4 text-sm">
            <p className="font-semibold">{c.heading}</p>
            <p className="mt-2 whitespace-pre-line text-muted">{c.body}</p>
            {c.cta_label && <p className="mt-2 text-muted">Button: {c.cta_label} → {c.cta_url}</p>}
            <p className="mt-3 text-xs text-muted">Reason: {c.reason}</p>
          </Card>
          <div className="mb-3 max-w-xs">
            <Select label="Show" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Everyone</option>
              <option value="sent">Delivered</option>
              <option value="queued">Waiting</option>
              <option value="failed">Failed</option>
              <option value="skipped">Skipped</option>
            </Select>
          </div>
          <DataTable<Person>
            label="People"
            rows={c.recipients}
            rowKey={(r) => r.email}
            empty={{ title: "Nobody here", body: "Nobody matches this filter." }}
            columns={[
              { key: "e", header: "Email", render: (r) => r.email },
              { key: "n", header: "Name", render: (r) => r.name || "—" },
              { key: "s", header: "Status", render: (r) => <Badge tone={PERSON_TONE[r.status as keyof typeof PERSON_TONE] ?? "neutral"}>{r.status}</Badge> },
              { key: "x", header: "Note", render: (r) => r.error || (r.sent_at ? new Date(r.sent_at).toLocaleString() : "") },
            ]}
          />
          {c.total > 300 && <p className="mt-2 text-xs text-muted">Showing the first 300 people.</p>}
        </>
      )}
      <ReasonModal
        open={stop}
        title="Stop sending"
        description="People who already got the email keep it. Everyone still waiting will not be emailed."
        confirmLabel="Stop sending"
        destructive
        onConfirm={(reason) => act("POST", `/admin/email/campaigns/${id}/cancel`, { reason }, "Sending stopped").then(() => undefined)}
        onClose={() => setStop(false)}
      />
    </>
  );
}
