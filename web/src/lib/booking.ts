/** Service booking helpers. Times are Lagos time (UTC+1, no daylight saving). */

export type HoursBlock = { day: number; start: string; end: string };
export type Place = "seller" | "buyer" | "campus";

export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** "16:30" -> "4:30 PM" */
export function timeLabel(hm: string): string {
  const [h, m] = hm.split(":").map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** Half-hour choices from 6 AM to 11:30 PM for the hours editor. */
export const TIME_CHOICES = Array.from({ length: 36 }, (_, i) => {
  const mins = 6 * 60 + i * 30;
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
});

/** "Mon–Fri 4:00 PM–9:00 PM · Sat 10:00 AM–6:00 PM": days with the same times are grouped when they run in a row. */
export function hoursSummary(hours: HoursBlock[]): string {
  const sorted = [...hours].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  const groups: { from: number; to: number; start: string; end: string }[] = [];
  for (const h of sorted) {
    const last = groups[groups.length - 1];
    if (last && last.to === h.day - 1 && last.start === h.start && last.end === h.end) last.to = h.day;
    else groups.push({ from: h.day, to: h.day, start: h.start, end: h.end });
  }
  return groups
    .map((g) => {
      const days = g.from === g.to ? DAYS[g.from] : `${DAYS[g.from]}–${DAYS[g.to]}`;
      return `${g.from === 0 && g.to === 6 ? "Every day" : days} ${timeLabel(g.start)}–${timeLabel(g.end)}`;
    })
    .join(" · ");
}

export const PLACE_LABEL: Record<Place, { seller: string; buyer: string }> = {
  seller: { seller: "At my place (my hall or area)", buyer: "At the seller's place" },
  buyer: { seller: "I go to the buyer's hall", buyer: "At my hall" },
  campus: { seller: "Somewhere else on campus", buyer: "Somewhere else on campus" },
};

const LAGOS_MS = 60 * 60 * 1000;

/** A UTC ISO time shown as Lagos time, e.g. "Tue 9 Dec, 4:30 PM". */
export function bookingWhen(iso: string): string {
  const d = new Date(new Date(iso).getTime() + LAGOS_MS);
  const day = d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
  const hm = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  return `${day.replace(",", "")}, ${timeLabel(hm)}`;
}

/** "2026-12-09" -> { weekday: "Tue", day: "9", month: "Dec" } */
export function dayParts(date: string) {
  const d = new Date(`${date}T12:00:00Z`);
  return {
    weekday: d.toLocaleDateString("en-GB", { weekday: "short", timeZone: "UTC" }),
    day: String(d.getUTCDate()),
    month: d.toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" }),
  };
}
