import { bookingWhen, hoursSummary, timeLabel } from "@/lib/booking";

describe("booking helpers", () => {
  it("labels 24-hour times in 12-hour form", () => {
    expect(timeLabel("00:30")).toBe("12:30 AM");
    expect(timeLabel("12:00")).toBe("12:00 PM");
    expect(timeLabel("16:05")).toBe("4:05 PM");
  });

  it("groups days that run in a row with the same hours", () => {
    const weekdays = [0, 1, 2, 3, 4].map((day) => ({ day, start: "16:00", end: "21:00" }));
    expect(hoursSummary([...weekdays, { day: 5, start: "10:00", end: "18:00" }])).toBe("Mon–Fri 4:00 PM–9:00 PM · Sat 10:00 AM–6:00 PM");
    expect(hoursSummary([0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, start: "08:00", end: "22:00" })))).toBe("Every day 8:00 AM–10:00 PM");
    expect(hoursSummary([{ day: 0, start: "09:00", end: "10:00" }, { day: 2, start: "09:00", end: "10:00" }])).toBe("Mon 9:00 AM–10:00 AM · Wed 9:00 AM–10:00 AM");
  });

  it("shows UTC booking times in Lagos time", () => {
    expect(bookingWhen("2026-12-08T15:00:00+00:00")).toBe("Tue 8 Dec, 4:00 PM");
  });
});
