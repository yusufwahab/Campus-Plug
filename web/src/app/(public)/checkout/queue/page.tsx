"use client";
import { useQueries } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { useSyncExternalStore } from "react";
import { StatusBadge } from "@/components/orders/parts";
import type { Order } from "@/components/orders/parts";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { api } from "@/lib/api";
import { RequireAuth } from "@/lib/auth";
import { naira } from "@/lib/format";

const KEY = "cp_pay_queue";
const noop = () => () => undefined;
const read = () => window.sessionStorage.getItem(KEY) ?? "[]";

/** The orders made from a cart. Pay for each in turn; paid ones tick off and the next is one tap away. */
function Queue() {
  const raw = useSyncExternalStore(noop, read, () => "[]");
  const ids = JSON.parse(raw) as string[];
  const orders = useQueries({ queries: ids.map((id) => ({ queryKey: ["order", id], queryFn: () => api<Order>(`/orders/${id}`), staleTime: 0 })) });
  const note = typeof window !== "undefined" ? window.sessionStorage.getItem("cp_pay_queue_note") : null;

  if (ids.length === 0) return <Button href="/orders">View your orders</Button>;
  const loaded = orders.every((q) => q.data);
  const list = orders.map((q) => q.data).filter((o): o is Order => !!o);
  const next = list.find((o) => o.status === "pending_payment");
  const total = list.filter((o) => o.status === "pending_payment").reduce((n, o) => n + o.buyer_total_kobo, 0);

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-2xl font-extrabold md:text-3xl">{next ? "Pay for your orders" : "All paid"}</h1>
      {note && <p role="alert" className="rounded-input bg-pending-bg p-3 text-sm text-pending-fg">Not everything went through. {note}</p>}
      {!loaded ? (
        <Skeleton className="h-40" />
      ) : (
        <Card className="divide-y divide-line p-0 md:p-0">
          {list.map((o) => (
            <div key={o.public_id} className="flex items-center justify-between gap-3 p-4">
              <div className="min-w-0">
                <p className="truncate font-semibold">{o.listing_title}</p>
                <p className="text-sm text-muted">{o.other_party} · {naira(o.buyer_total_kobo)}</p>
              </div>
              {o.status === "pending_payment" ? (
                <Button href={`/checkout/${o.public_id}`} variant={o === next ? "primary" : "tertiary"}>Pay</Button>
              ) : (
                <span className="flex items-center gap-1.5 text-sm font-semibold text-verified-fg">
                  <CheckCircle2 className="size-4" aria-hidden="true" />
                  <StatusBadge status={o.status} />
                </span>
              )}
            </div>
          ))}
        </Card>
      )}
      {next ? (
        <p className="text-sm text-muted">Still to pay: {naira(total)}. Each order is paid separately and held until you confirm delivery.</p>
      ) : (
        loaded && <Button href="/orders">View your orders</Button>
      )}
    </div>
  );
}

export default function QueuePage() {
  return (
    <RequireAuth>
      <Queue />
    </RequireAuth>
  );
}
