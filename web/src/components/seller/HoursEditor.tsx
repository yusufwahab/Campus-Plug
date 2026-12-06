"use client";
import { DAYS, PLACE_LABEL, TIME_CHOICES, hoursSummary, timeLabel } from "@/lib/booking";
import type { HoursBlock, Place } from "@/lib/booking";

export type BookingSettings = { hours: HoursBlock[]; capacity: number; places: Place[] };

const FULL_DAY = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** Weekly hours (one block a day), how many bookings fit at once, and where the service happens. */
export function HoursEditor({ value, onChange }: { value: BookingSettings; onChange: (v: BookingSettings) => void }) {
  const byDay = (d: number) => value.hours.find((h) => h.day === d);
  const setDay = (d: number, block: HoursBlock | null) =>
    onChange({ ...value, hours: [...value.hours.filter((h) => h.day !== d), ...(block ? [block] : [])].sort((a, b) => a.day - b.day) });

  function preset(days: number[], start: string, end: string) {
    onChange({ ...value, hours: days.map((day) => ({ day, start, end })) });
  }

  return (
    <div className="space-y-5">
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">When can people book you?</legend>
        <p className="text-xs text-muted">Buyers only see free times inside these hours, so you are never double-booked.</p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button type="button" onClick={() => preset([0, 1, 2, 3, 4], "16:00", "21:00")} className="min-h-9 rounded-full border border-line bg-white px-3 text-xs font-semibold hover:border-ink">
            Weekdays 4–9 PM
          </button>
          <button type="button" onClick={() => preset([5, 6], "10:00", "18:00")} className="min-h-9 rounded-full border border-line bg-white px-3 text-xs font-semibold hover:border-ink">
            Weekends 10 AM–6 PM
          </button>
          <button type="button" onClick={() => preset([0, 1, 2, 3, 4, 5, 6], "09:00", "21:00")} className="min-h-9 rounded-full border border-line bg-white px-3 text-xs font-semibold hover:border-ink">
            Every day 9 AM–9 PM
          </button>
        </div>
        <ul className="divide-y divide-line rounded-input border border-line bg-white">
          {DAYS.map((label, d) => {
            const block = byDay(d);
            return (
              <li key={d} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                <label className="flex min-h-11 w-28 items-center gap-2 text-sm font-semibold">
                  <input type="checkbox" className="size-5 accent-forest" checked={!!block} onChange={(e) => setDay(d, e.target.checked ? { day: d, start: "16:00", end: "21:00" } : null)} />
                  {label}
                </label>
                {block ? (
                  <div className="flex items-center gap-2 text-sm">
                    <select aria-label={`${FULL_DAY[d]} opens`} value={block.start} onChange={(e) => setDay(d, { ...block, start: e.target.value })} className="min-h-11 rounded-input border border-line bg-white px-2">
                      {TIME_CHOICES.slice(0, -1).map((t) => <option key={t} value={t}>{timeLabel(t)}</option>)}
                    </select>
                    <span className="text-muted">to</span>
                    <select aria-label={`${FULL_DAY[d]} closes`} value={block.end} onChange={(e) => setDay(d, { ...block, end: e.target.value })} className="min-h-11 rounded-input border border-line bg-white px-2">
                      {TIME_CHOICES.filter((t) => t > block.start).map((t) => <option key={t} value={t}>{timeLabel(t)}</option>)}
                    </select>
                  </div>
                ) : (
                  <span className="text-sm text-muted">Closed</span>
                )}
              </li>
            );
          })}
        </ul>
        {value.hours.length > 0 && <p className="text-xs text-muted">Buyers see: {hoursSummary(value.hours)}</p>}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Where does it happen?</legend>
        <p className="text-xs text-muted">Choose all that work for you. The exact spot is shared in chat, never a room number.</p>
        {(Object.keys(PLACE_LABEL) as Place[]).map((p) => (
          <label key={p} className="flex min-h-11 items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-5 accent-forest"
              checked={value.places.includes(p)}
              onChange={(e) => {
                const next = e.target.checked ? [...value.places, p] : value.places.filter((x) => x !== p);
                if (next.length) onChange({ ...value, places: (Object.keys(PLACE_LABEL) as Place[]).filter((x) => next.includes(x)) });
              }}
            />
            {PLACE_LABEL[p].seller}
          </label>
        ))}
      </fieldset>

      <label className="block space-y-1.5">
        <span className="text-sm font-semibold">How many bookings can you take at the same time?</span>
        <select value={value.capacity} onChange={(e) => onChange({ ...value, capacity: Number(e.target.value) })} className="min-h-11 w-full rounded-input border border-line bg-white px-4 md:w-48">
          {[1, 2, 3, 4, 5, 10].map((n) => <option key={n} value={n}>{n === 1 ? "1 (just me)" : n}</option>)}
        </select>
      </label>
    </div>
  );
}
