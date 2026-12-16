"use client";
import Link from "next/link";
import { DataTable } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/admin/PageHeader";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { components } from "@/lib/api-schema";
import { STATUS_LABEL, STATUS_TONE } from "@/lib/campaign";
import { useApiQuery } from "@/lib/hooks";

type Row = components["schemas"]["CampaignRow"];

export default function AdminEmail() {
  const rows = useApiQuery<Row[]>(["admin-email"], "/admin/email/campaigns");
  return (
    <>
      <PageHeader title="Email">
        <Button href="/admin/email/new">New email</Button>
      </PageHeader>
      <p className="mb-4 max-w-2xl text-sm text-muted">
        Send a message to people on the platform, to people who are not on it yet, or both. Emails go out a few at a time, and every one has an unsubscribe link.
      </p>
      <DataTable
        label="Emails sent"
        rows={rows.data}
        loading={rows.isPending}
        error={rows.isError ? rows.error.message : null}
        onRetry={() => void rows.refetch()}
        rowKey={(r) => r.id}
        empty={{ title: "No emails yet", body: "Choose New email to write or pick a ready-made message." }}
        columns={[
          { key: "s", header: "Subject", render: (r) => <Link href={`/admin/email/${r.id}`} className="font-semibold underline">{r.subject}</Link> },
          { key: "st", header: "Status", render: (r) => <Badge tone={STATUS_TONE[r.status] ?? "neutral"}>{STATUS_LABEL[r.status] ?? r.status}</Badge> },
          { key: "p", header: "Delivered", render: (r) => `${r.sent} of ${r.total}${r.failed ? ` (${r.failed} failed)` : ""}` },
          { key: "b", header: "By", render: (r) => r.created_by },
          { key: "d", header: "Created", render: (r) => new Date(r.created_at).toLocaleString() },
        ]}
      />
    </>
  );
}
