"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Select } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { api } from "@/lib/api";
import { useMe } from "@/lib/auth";
import type { components } from "@/lib/api-schema";
import { RequestCard } from "@/components/requests/RequestCard";

type Req = components["schemas"]["RequestOut"];
type Category = components["schemas"]["CategoryOut"];

function Requests() {
  const me = useMe();
  const mine = useSearchParams().get("mine") === "1" && !!me.data;
  const [category, setCategory] = useState("");
  const categories = useQuery({ queryKey: ["categories"], queryFn: () => api<Category[]>("/categories"), enabled: !mine });
  const feed = useQuery({
    queryKey: ["requests", mine ? "mine" : category],
    queryFn: () => (mine ? api<Req[]>("/requests/mine") : api<Req[]>("/requests", { query: { category } })),
    refetchInterval: 15000,
  });
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-extrabold">{mine ? "My requests" : "Requests"}</h1>
          <p className="text-sm text-muted">{mine ? "What you have asked the campus for." : "Students asking the campus for something. Sellers reply in chat."}</p>
          {me.data && (
            <Link href={mine ? "/requests" : "/requests?mine=1"} className="mt-1 inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4">
              {mine ? "See everyone's requests" : "See my requests"}
            </Link>
          )}
        </div>
        <div className="flex items-end gap-2">
          <div className={mine ? "hidden" : "w-44"}>
            <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {categories.data?.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
            </Select>
          </div>
          <Button href="/requests/new">Plug Me</Button>
        </div>
      </div>
      {feed.isPending && <div role="status" aria-label="Loading" className="grid gap-3 md:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28" />)}</div>}
      {feed.isError && <ErrorState message={feed.error.message} onRetry={() => void feed.refetch()} />}
      {feed.data && !feed.data.length && mine && <EmptyState title="You have not asked for anything yet" body="Post a Plug Me request and sellers will message you." action={{ label: "Post a request", href: "/requests/new" }} />}
      {feed.data && !feed.data.length && !mine && <EmptyState title="No open requests" body="Need something? Post a Plug Me request and sellers will message you." action={{ label: "Post a request", href: "/requests/new" }} />}
      {feed.data && feed.data.length > 0 && (
        <ul className="grid gap-3 md:grid-cols-2">
          {feed.data.map((r) => <li key={r.id}><RequestCard r={r} /></li>)}
        </ul>
      )}
    </div>
  );
}

export default function RequestsPage() {
  return (
    <Suspense>
      <Requests />
    </Suspense>
  );
}
