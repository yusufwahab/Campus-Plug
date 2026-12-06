"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { StatusBadge } from "@/components/orders/parts";
import type { Order } from "@/components/orders/parts";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { EmptyState, ErrorState } from "@/components/ui/States";
import { api } from "@/lib/api";
import { bookingWhen } from "@/lib/booking";

const UPCOMING = ["paid", "accepted", "preparing", "ready"];
const LAGOS_MS = 60 * 60 * 1000;

/** "Today", "Tomorrow" or "Tue 9 Dec", worked out in campus (Lagos) time. */
function dayHeading(iso: string, now: Date): string {
  const key = (d: Date) => new Date(d.getTime() + LAGOS_MS).toISOString().slice(0, 10);
  const day = key(new Date(iso));
  if (day === key(now)) return "Today";
  if (day === key(new Date(now.getTime() + 86_400_000))) return "Tomorrow";
  return bookingWhen(iso).split(",")[0];
}

/** The seller's diary: upcoming service bookings grouped by day, soonest first. */
export default function SellerBookings() {
  const orders = useQuery({ queryKey: ["seller-orders"], queryFn: () => api<Order[]>("/seller/orders"), refetchInterval: 30000 });
  const now = new Date();
  const upcoming = (orders.data ?? [])
    .filter((o) => o.listing_type === "service" && o.booking_at && UPCOMING.includes(o.status) && new Date(o.booking_at).getTime() > now.getTime() - 3 * 3600_000)
    .sort((a, b) => a.booking_at!.localeCompare(b.booking_at!));
  const groups = upcoming.reduce<{ heading: string; items: Order[] }[]>((acc, o) => {
    const heading = dayHeading(o.booking_at!, now);
    const last = acc[acc.length - 1];
    if (last && last.heading === heading) last.items.push(o);
    else acc.push({ heading, items: [o] });
    return acc;
  }, []);

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold md:text-3xl">Bookings</h1>
        <p className="text-sm text-muted">Your upcoming service bookings. Change your weekly hours on each service listing.</p>
      </div>
      {orders.isPending && <div role="status" aria-label="Loading" className="space-y-2">{Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-20" />)}</div>}
      {orders.isError && <ErrorState message={orders.error.message} onRetry={() => void orders.refetch()} />}
      {orders.data && groups.length === 0 && <EmptyState title="No upcoming bookings" body="When buyers book your services, they show here by day." action={{ label: "Your listings", href: "/seller/listings" }} />}
      {groups.map((g) => (
        <section key={g.heading} aria-label={g.heading} className="space-y-2">
          <h2 className="text-base font-bold">{g.heading}</h2>
          <ul className="space-y-2">
            {g.items.map((o) => (
              <li key={o.public_id}>
                <Link href={`/seller/orders/${o.public_id}`} className="block rounded-card focus-visible:outline-offset-4">
                  <Card className="flex items-center gap-4 hover:border-ink">
                    <p className="w-20 shrink-0 font-heading text-lg font-extrabold">{bookingWhen(o.booking_at!).split(", ")[1]}</p>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{o.listing_title}</p>
                      <p className="truncate text-sm text-muted">
                        {o.other_party} · {o.booking_place === "buyer" ? "At their hall" : o.booking_place === "campus" ? o.booking_place_note : "At your place"}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <StatusBadge status={o.status} />
                      {o.proposed_booking_at && <span className="rounded-full bg-pending-bg px-2 py-0.5 text-xs font-bold text-pending-fg">New time asked</span>}
                      {o.actions.includes("accept") && <span className="rounded-full bg-lime px-2 py-0.5 text-xs font-bold">Needs you</span>}
                    </div>
                  </Card>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
