"use client";
import { Download } from "lucide-react";
import { useState } from "react";
import { DataTable } from "@/components/admin/DataTable";
import { PageHeader } from "@/components/admin/PageHeader";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { API_ORIGIN, tokenStore } from "@/lib/api";
import type { components } from "@/lib/api-schema";
import { useApiQuery } from "@/lib/hooks";

type Page = components["schemas"]["WaitlistPage"];
const PAGE_SIZE = 20;

export default function AdminWaitlist() {
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const list = useApiQuery<Page>(["admin-waitlist"], "/admin/waitlist", { page, page_size: PAGE_SIZE });

  async function exportCsv() {
    setBusy(true);
    try {
      const res = await fetch(`${API_ORIGIN}/api/v1/admin/exports/waitlist.csv`, { headers: { Authorization: `Bearer ${tokenStore.get()}` } });
      if (!res.ok) throw new Error("Export failed");
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = "waitlist.csv";
      a.click();
      URL.revokeObjectURL(url);
      toast("waitlist.csv downloaded");
    } catch {
      toast("Could not export. Try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeader title="Waitlist">
        <Button variant="tertiary" loading={busy} onClick={() => void exportCsv()}>
          <Download className="size-4" aria-hidden="true" />
          Export CSV
        </Button>
      </PageHeader>
      <p className="mb-4 text-sm text-muted">
        {list.data ? `${list.data.total} ${list.data.total === 1 ? "person has" : "people have"} joined.` : "People who signed up before launch."} The source is the
        <code className="mx-1 rounded bg-white px-1.5 py-0.5 text-xs">?src=</code>
        from the link or QR code they came through, for example <code className="rounded bg-white px-1.5 py-0.5 text-xs">/waitlist?src=flyer-hall-a</code>.
      </p>
      <DataTable
        label="Waitlist"
        rows={list.data?.items}
        loading={list.isPending}
        error={list.isError ? list.error.message : null}
        onRetry={() => void list.refetch()}
        rowKey={(r) => r.id}
        page={page}
        pageSize={PAGE_SIZE}
        total={list.data?.total}
        onPage={setPage}
        empty={{ title: "No one yet", body: "Sign-ups from the waitlist page appear here." }}
        columns={[
          { key: "name", header: "Name", render: (r) => r.name },
          { key: "email", header: "Email", render: (r) => r.email },
          { key: "phone", header: "Phone", render: (r) => r.phone ?? "None" },
          { key: "source", header: "Source", render: (r) => r.source ?? "None" },
          { key: "date", header: "Joined", render: (r) => new Date(r.created_at).toLocaleString("en-NG", { dateStyle: "medium", timeStyle: "short" }) },
        ]}
      />
    </>
  );
}
