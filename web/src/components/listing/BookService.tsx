"use client";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarClock, MapPin } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormError } from "@/components/auth/AuthCard";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Field";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiError, api } from "@/lib/api";
import type { components } from "@/lib/api-schema";
import { PLACE_LABEL, bookingWhen, dayParts } from "@/lib/booking";
import type { Place } from "@/lib/booking";
import { naira } from "@/lib/format";

type Availability = components["schemas"]["AvailabilityOut"];

function minutes(n: number) {
  return n < 60 ? `${n} minutes` : `${Math.round((n / 60) * 10) / 10} hour${n === 60 ? "" : "s"}`;
}

/** Three short steps: pick a free time, say where, then review and pay. */
export function BookService({ listingId, priceKobo, depositKobo }: { listingId: string; priceKobo: number; depositKobo: number | null | undefined }) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [day, setDay] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [spot, setSpot] = useState("");
  const [note, setNote] = useState("");
  const [promo, setPromo] = useState("");
  const [discount, setDiscount] = useState(0);
  const [promoMsg, setPromoMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const avail = useQuery({ queryKey: ["availability", listingId], queryFn: () => api<Availability>(`/listings/${listingId}/availability`), staleTime: 30_000 });
  const days = avail.data?.days ?? [];
  const places = (avail.data?.places ?? ["seller"]) as Place[];
  const chosenDay = days.find((d) => d.date === (day ?? days[0]?.date));
  const where = place ?? places[0];
  const payNow = Math.max((depositKobo ?? priceKobo) - discount, 0);

  async function checkPromo() {
    setPromoMsg(null);
    setDiscount(0);
    if (!promo.trim()) return;
    try {
      const r = await api<{ discount_kobo: number; description: string }>("/promos/validate", { method: "POST", body: { code: promo.trim(), listing_id: listingId, quantity: 1 } });
      setDiscount(r.discount_kobo);
      setPromoMsg({ ok: true, text: `${r.description}: ${naira(r.discount_kobo)} off` });
    } catch (err) {
      setPromoMsg({ ok: false, text: err instanceof ApiError ? err.message : "Could not check the code." });
    }
  }

  async function book() {
    setError(null);
    setBusy(true);
    try {
      const order = await api<{ public_id: string }>("/orders", {
        method: "POST",
        body: { listing_id: listingId, booking_at: slot, booking_place: where, booking_place_note: where === "campus" ? spot.trim() : "", note, promo_code: promo.trim() || null },
      });
      router.push(`/checkout/${order.public_id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not book this time.");
      if (err instanceof ApiError && err.status === 409) {
        // Someone took the slot first: refresh the times and go back to choose again.
        setSlot(null);
        setStep(1);
        void avail.refetch();
      }
      setBusy(false);
    }
  }

  const back = (to: 1 | 2) => (
    <button type="button" onClick={() => { setError(null); setStep(to); }} className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold underline underline-offset-4">
      <ArrowLeft className="size-4" aria-hidden="true" /> Back
    </button>
  );

  return (
    <div className="space-y-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">Step {step} of 3</p>

      {step === 1 && (
        <div className="space-y-4">
          <h3 className="text-base font-bold">Pick a day and time</h3>
          {avail.isPending && <Skeleton className="h-32 w-full" />}
          {avail.isError && <FormError message="Could not load free times. Try again." />}
          {avail.data && days.length === 0 && (
            <p className="rounded-input bg-pending-bg p-3 text-sm text-pending-fg">No free times in the next two weeks. Message the seller to arrange a time.</p>
          )}
          {days.length > 0 && (
            <>
              <div role="radiogroup" aria-label="Day" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {days.map((d) => {
                  const p = dayParts(d.date);
                  const on = d.date === chosenDay?.date;
                  return (
                    <button key={d.date} type="button" role="radio" aria-checked={on} aria-label={`${p.weekday} ${p.day} ${p.month}`} onClick={() => { setDay(d.date); setSlot(null); }}
                      className={`flex min-h-16 w-14 shrink-0 flex-col items-center justify-center rounded-input border-2 text-xs ${on ? "border-ink bg-lime/40" : "border-line bg-white"}`}>
                      <span className="font-semibold text-muted">{p.weekday}</span>
                      <span className="font-heading text-lg font-extrabold">{p.day}</span>
                      <span className="text-muted">{p.month}</span>
                    </button>
                  );
                })}
              </div>
              <div role="radiogroup" aria-label="Time" className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {chosenDay?.slots.map((s) => (
                  <button key={s.at} type="button" role="radio" aria-checked={slot === s.at} onClick={() => setSlot(s.at)}
                    className={`min-h-11 rounded-input border-2 text-sm font-semibold ${slot === s.at ? "border-ink bg-lime/40" : "border-line bg-white"}`}>
                    {s.label}
                  </button>
                ))}
              </div>
              {avail.data && <p className="text-xs text-muted">Each booking takes about {minutes(avail.data.duration_min)}. Times are campus time.</p>}
            </>
          )}
          <Button className="w-full" disabled={!slot} onClick={() => setStep(2)}>
            Next
          </Button>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          <h3 className="text-base font-bold">Where should it happen?</h3>
          <fieldset className="grid gap-2">
            <legend className="sr-only">Place</legend>
            {places.map((p) => (
              <label key={p} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-input border-2 px-4 text-sm font-semibold ${where === p ? "border-ink bg-lime/30" : "border-line"}`}>
                <input type="radio" name="place" checked={where === p} onChange={() => setPlace(p)} className="accent-forest" />
                {PLACE_LABEL[p].buyer}
              </label>
            ))}
          </fieldset>
          {where === "campus" && <Input label="Where on campus?" placeholder="For example: Faculty of Science" value={spot} onChange={(e) => setSpot(e.target.value)} hint="Name the place, not a room number. Share the exact spot in chat." />}
          <Textarea label="Note to the seller (optional)" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          <FormError message={error} />
          <Button className="w-full" disabled={where === "campus" && spot.trim().length < 2} onClick={() => setStep(3)}>
            Next
          </Button>
          {back(1)}
        </div>
      )}

      {step === 3 && slot && (
        <div className="space-y-4">
          <h3 className="text-base font-bold">Check and pay</h3>
          <dl className="space-y-2 rounded-input bg-ground p-3 text-sm">
            <div className="flex items-start gap-2">
              <CalendarClock className="mt-0.5 size-4 shrink-0 text-forest" aria-hidden="true" />
              <div><dt className="sr-only">When</dt><dd className="font-semibold">{bookingWhen(slot)}</dd></div>
            </div>
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 size-4 shrink-0 text-forest" aria-hidden="true" />
              <div><dt className="sr-only">Where</dt><dd className="font-semibold">{where === "campus" ? spot.trim() : PLACE_LABEL[where].buyer}</dd></div>
            </div>
          </dl>
          <div className="space-y-1.5">
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <Input label="Promo code (optional)" value={promo} onChange={(e) => { setPromo(e.target.value); setDiscount(0); setPromoMsg(null); }} autoCapitalize="characters" />
              </div>
              <Button variant="secondary" onClick={() => void checkPromo()} disabled={!promo.trim()}>Apply</Button>
            </div>
            {promoMsg && <p role="status" className={`text-xs font-medium ${promoMsg.ok ? "text-verified-fg" : "text-danger-fg"}`}>{promoMsg.text}</p>}
          </div>
          <div className="rounded-input border border-line p-3 text-sm">
            {depositKobo ? (
              <>
                <p className="flex justify-between"><span>Deposit now</span><strong>{naira(payNow)}</strong></p>
                <p className="mt-1 flex justify-between text-muted"><span>Pay the seller after</span><span>{naira(Math.max(priceKobo - depositKobo, 0))}</span></p>
              </>
            ) : (
              <p className="flex justify-between"><span>Pay now</span><strong>{naira(payNow)}</strong></p>
            )}
            <p className="mt-2 text-xs text-muted">Held safely until the service is done. If the seller does not accept, you get it all back.</p>
          </div>
          <FormError message={error} />
          <Button className="w-full" loading={busy} onClick={() => void book()}>
            Continue to checkout
          </Button>
          {back(2)}
        </div>
      )}
    </div>
  );
}
