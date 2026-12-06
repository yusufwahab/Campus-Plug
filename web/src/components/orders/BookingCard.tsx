"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, MapPin } from "lucide-react";
import { useState } from "react";
import { FormError } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Field";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { ApiError, api } from "@/lib/api";
import type { components } from "@/lib/api-schema";
import { PLACE_LABEL, bookingWhen, dayParts } from "@/lib/booking";
import type { Place } from "@/lib/booking";
import type { Order } from "./parts";

type Availability = components["schemas"]["AvailabilityOut"];

/** Picks a new time. Buyers choose from the seller's free slots; sellers (or listings without hours) pick any time. */
function NewTime({ order, onPicked }: { order: Order; onPicked: (iso: string) => void }) {
  const isBuyer = order.role === "buyer";
  const avail = useQuery({ queryKey: ["availability", order.listing_id], queryFn: () => api<Availability>(`/listings/${order.listing_id}/availability`), enabled: isBuyer });
  const [day, setDay] = useState<string | null>(null);
  const [free, setFree] = useState("");
  const days = avail.data?.days ?? [];
  if (isBuyer && avail.isPending) return <p className="text-sm text-muted">Loading free times…</p>;
  if (isBuyer && days.length > 0) {
    const chosen = days.find((d) => d.date === (day ?? days[0].date));
    return (
      <div className="space-y-3">
        <div role="radiogroup" aria-label="Day" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {days.map((d) => {
            const p = dayParts(d.date);
            const on = d.date === chosen?.date;
            return (
              <button key={d.date} type="button" role="radio" aria-checked={on} aria-label={`${p.weekday} ${p.day} ${p.month}`} onClick={() => setDay(d.date)}
                className={`flex min-h-16 w-14 shrink-0 flex-col items-center justify-center rounded-input border-2 text-xs ${on ? "border-ink bg-lime/40" : "border-line bg-white"}`}>
                <span className="font-semibold text-muted">{p.weekday}</span>
                <span className="font-heading text-lg font-extrabold">{p.day}</span>
              </button>
            );
          })}
        </div>
        <div className="grid grid-cols-3 gap-2">
          {chosen?.slots.map((s) => (
            <button key={s.at} type="button" onClick={() => onPicked(s.at)} className="min-h-11 rounded-input border-2 border-line bg-white text-sm font-semibold hover:border-ink">
              {s.label}
            </button>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <Input label="New date and time" type="datetime-local" value={free} onChange={(e) => setFree(e.target.value)} />
      <Button className="w-full" disabled={!free} onClick={() => onPicked(new Date(free).toISOString())}>
        Suggest this time
      </Button>
    </div>
  );
}

/** When and where a service happens, and moving it: one side suggests a new time, the other accepts or declines. */
export function BookingCard({ order: o }: { order: Order }) {
  const client = useQueryClient();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!o.booking_at) return null;
  const isBuyer = o.role === "buyer";
  const place = (o.booking_place ?? "seller") as Place;
  const sellerView: Record<Place, string> = { seller: "At your place", buyer: "At the buyer's hall", campus: o.booking_place_note };
  const where = place === "campus" ? o.booking_place_note : isBuyer ? PLACE_LABEL[place].buyer : sellerView[place];

  async function call(path: string, body?: unknown, done = "Booking updated") {
    setBusy(true);
    setError(null);
    try {
      await api(`/orders/${o.public_id}/${path}`, { method: "POST", body });
      await client.invalidateQueries({ queryKey: ["order", o.public_id] });
      toast(done);
      setOpen(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3" aria-label="Booking">
      <h2 className="text-lg font-bold">Booking</h2>
      <dl className="space-y-2 text-sm">
        <div className="flex items-start gap-2">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-forest" aria-hidden="true" />
          <div><dt className="sr-only">When</dt><dd className="font-semibold">{bookingWhen(o.booking_at)}</dd></div>
        </div>
        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0 text-forest" aria-hidden="true" />
          <div><dt className="sr-only">Where</dt><dd className="font-semibold">{where}</dd></div>
        </div>
      </dl>
      {o.proposed_booking_at && (
        <div role="status" className="space-y-2 rounded-input bg-pending-bg p-3 text-sm text-pending-fg">
          <p>
            {o.proposed_by_me ? "You suggested" : `${o.other_party} suggested`} a new time: <strong>{bookingWhen(o.proposed_booking_at)}</strong>
            {o.proposed_by_me ? ". Waiting for an answer." : "."}
          </p>
          <div className="flex flex-wrap gap-2">
            {!o.proposed_by_me && <Button loading={busy} onClick={() => void call("reschedule/accept", undefined, "Booking moved")}>Accept new time</Button>}
            <Button variant="tertiary" loading={busy} onClick={() => void call("reschedule/decline", undefined, o.proposed_by_me ? "Suggestion withdrawn" : "Kept the original time")}>
              {o.proposed_by_me ? "Withdraw" : "Keep original time"}
            </Button>
          </div>
        </div>
      )}
      <FormError message={error} />
      {o.actions.includes("reschedule") && (
        <Button variant="tertiary" onClick={() => { setError(null); setOpen(true); }}>
          Suggest a new time
        </Button>
      )}
      <Modal open={open} title="Suggest a new time" onClose={() => setOpen(false)}>
        <p className="mb-3 text-sm text-muted">Nothing changes until {isBuyer ? "the seller" : "the buyer"} accepts. The current time stays until then.</p>
        {open && <NewTime order={o} onPicked={(iso) => void call("reschedule", { booking_at: iso }, "New time suggested")} />}
        <FormError message={error} />
      </Modal>
    </Card>
  );
}
