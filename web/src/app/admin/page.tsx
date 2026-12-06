"use client";
import Link from "next/link";
import { useState } from "react";
import { PageHeader } from "@/components/admin/PageHeader";
import { Select } from "@/components/ui/Field";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/Toast";
import { API_ORIGIN, tokenStore } from "@/lib/api";
import { naira } from "@/lib/format";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { ErrorState } from "@/components/ui/States";
import type { components } from "@/lib/api-schema";
import { useApiQuery } from "@/lib/hooks";

type Overview = components["schemas"]["Overview"];
type Analytics = components["schemas"]["AdminAnalytics"];

function AnalyticsPanel() {
  const [days, setDays] = useState("30");
  const toast = useToast();
  async function downloadAnalytics() {
    try {
      const res = await fetch(`${API_ORIGIN}/api/v1/admin/analytics.csv?days=${days}`, { headers: { Authorization: `Bearer ${tokenStore.get()}` } });
      if (!res.ok) throw new Error("failed");
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement("a");
      link.href = url;
      link.download = "analytics.csv";
      link.click();
      URL.revokeObjectURL(url);
      toast("analytics.csv downloaded");
    } catch {
      toast("Could not export. Try again.", "error");
    }
  }
  const a = useApiQuery<Analytics>(["admin-analytics"], "/admin/analytics", { days });
  const d = a.data;
  const groups: { title: string; rows: [string, string][] }[] = d
    ? [
        { title: "Discovery", rows: [["Searches", String(d.searches)], ["Searches with no results", String(d.empty_searches)], ["Listing views", String(d.listing_views)], ["Contacts", String(d.contacts)]] },
        { title: "Deals", rows: [["Chats started", String(d.chats)], ["Requests posted", String(d.requests)], ["Orders", String(d.orders)], ["Confirmed deals", String(d.confirmed_deals)], ["Repeat buyers", String(d.repeat_buyers)]] },
        { title: "Community", rows: [["Active sellers", String(d.active_sellers)], ["Reviews", String(d.reviews)], ["Reports and disputes", String(d.reports + d.disputes)]] },
        { title: "Money", rows: [["Protected sales", naira(d.revenue_kobo)], ["Commission earned", naira(d.commission_kobo)]] },
      ]
    : [];
  return (
    <section aria-labelledby="analytics" className="mt-10 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="analytics" className="text-xl font-bold">Marketplace activity</h2>
        <div className="flex items-end gap-2">
          <div className="w-40">
            <Select label="Period" value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </Select>
          </div>
          <Button variant="tertiary" onClick={() => void downloadAnalytics()}>Download CSV</Button>
        </div>
      </div>
      {a.isError && <ErrorState message={a.error.message} onRetry={() => void a.refetch()} />}
      {a.isPending && <Skeleton className="h-64" />}
      {groups.length > 0 && (
        <Card className="grid gap-x-10 gap-y-6 md:grid-cols-2">
          {groups.map((g) => (
            <div key={g.title}>
              <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-muted">{g.title}</h3>
              <dl className="divide-y divide-line">
                {g.rows.map(([label, value]) => (
                  <div key={label} className="flex items-baseline justify-between gap-3 py-2">
                    <dt className="text-sm">{label}</dt>
                    <dd className="font-heading text-lg font-extrabold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </Card>
      )}
      {d && d.top_empty_searches.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-semibold">Most common searches with no results</h3>
          <ul className="flex flex-wrap gap-2 text-sm">
            {(d.top_empty_searches as { query: string; count: number }[]).map((q) => (
              <li key={q.query} className="rounded-full border border-line bg-white px-3 py-1">{q.query} ({q.count})</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

const stats: { key: keyof Overview; label: string; href: string }[] = [
  { key: "users", label: "Users", href: "/admin/users" },
  { key: "sellers", label: "Sellers", href: "/admin/sellers" },
  { key: "verified_sellers", label: "Verified sellers", href: "/admin/sellers" },
  { key: "active_listings", label: "Active listings", href: "/admin/listings" },
];

export default function AdminOverview() {
  const overview = useApiQuery<Overview>(["admin-overview"], "/admin/overview");
  const o = overview.data;
  const todo: { label: string; count: number; href: string; action: string }[] = o
    ? [
        { label: "Seller verifications waiting for review", count: o.pending_verifications, href: "/admin/verification", action: "Review" },
        { label: "Open reports to assess", count: o.open_reports, href: "/admin/reports", action: "Review" },
      ]
    : [];
  return (
    <>
      <PageHeader title="Admin overview" />
      {overview.isPending && (
        <div role="status" aria-label="Loading" className="space-y-4">
          <Skeleton className="h-32" />
          <Skeleton className="h-24" />
        </div>
      )}
      {overview.isError && <ErrorState message={overview.error.message} onRetry={() => void overview.refetch()} />}
      {o && (
        <div className="space-y-6">
          <section aria-labelledby="attention">
            <h2 id="attention" className="mb-2 text-sm font-bold uppercase tracking-wider text-muted">Needs your attention</h2>
            <Card className="divide-y divide-line p-0 md:p-0">
              {todo.map((t) => (
                <div key={t.label} className="flex items-center justify-between gap-3 px-4 py-3 md:px-5">
                  <div className="flex items-center gap-3">
                    <span className={t.count > 0 ? "grid size-9 place-items-center rounded-full bg-pending-bg font-heading text-lg font-extrabold text-pending-fg" : "grid size-9 place-items-center rounded-full bg-ground font-heading text-lg font-extrabold text-muted"}>{t.count}</span>
                    <p className="text-sm font-medium">{t.label}</p>
                  </div>
                  {t.count > 0 ? (
                    <Link href={t.href} className="text-sm font-semibold underline underline-offset-4">{t.action}</Link>
                  ) : (
                    <span className="text-sm text-muted">All clear</span>
                  )}
                </div>
              ))}
            </Card>
          </section>
          <section aria-label="Marketplace totals">
            <dl className="grid grid-cols-2 divide-line rounded-card border border-line bg-white md:grid-cols-4 md:divide-x">
              {stats.map((t, i) => (
                <div key={t.key} className={i > 1 ? "border-t border-line p-4 md:border-t-0 md:p-5" : "p-4 md:p-5"}>
                  <dt className="text-sm text-muted">
                    <Link href={t.href} className="hover:underline">{t.label}</Link>
                  </dt>
                  <dd className="font-heading text-3xl font-extrabold tabular-nums">{o[t.key]}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      )}
      <AnalyticsPanel />
    </>
  );
}
