import { describe, it, expect } from "vitest";
import { upcomingFestivals, daysLabel, countdownHeadlines, DEFAULT_FESTIVAL_SETTINGS } from "@/lib/festivals";

describe("upcoming festivals", () => {
  it("counts days to a fixed-date festival", () => {
    const r = upcomingFestivals(DEFAULT_FESTIVAL_SETTINGS, new Date(2026, 11, 20), 3);
    const xmas = r.find((x) => x.festival.id === "christmas");
    expect(xmas?.days).toBe(5);
    expect(r[0].days).toBeLessThanOrEqual(r[1].days);
  });
  it("rolls to next year after the day has passed", () => {
    const r = upcomingFestivals(DEFAULT_FESTIVAL_SETTINGS, new Date(2026, 11, 26), 30);
    expect(r.find((x) => x.festival.id === "christmas")!.days).toBeGreaterThan(300);
  });
  it("skips festivals the admin turned off", () => {
    const r = upcomingFestivals({ ...DEFAULT_FESTIVAL_SETTINGS, disabled: ["christmas"] }, new Date(2026, 11, 20), 30);
    expect(r.some((x) => x.festival.id === "christmas")).toBe(false);
  });
  it("words the countdown", () => { expect(daysLabel(0)).toBe("today"); expect(daysLabel(1)).toBe("tomorrow"); expect(daysLabel(5)).toBe("in 5 days"); });
  it("shows a header headline only inside the countdown window", () => {
    const five = countdownHeadlines(DEFAULT_FESTIVAL_SETTINGS, new Date(2026, 11, 20));
    expect(five.some((t) => /Christmas in 5 days/.test(t))).toBe(true);
    expect(countdownHeadlines(DEFAULT_FESTIVAL_SETTINGS, new Date(2026, 11, 10)).some((t) => /Christmas/.test(t))).toBe(false);
    expect(countdownHeadlines({ ...DEFAULT_FESTIVAL_SETTINGS, countdownDays: 14 }, new Date(2026, 11, 12)).some((t) => /Christmas in 13 days/.test(t))).toBe(true);
  });
  it("is empty when the countdown is switched off", () => {
    expect(countdownHeadlines({ ...DEFAULT_FESTIVAL_SETTINGS, countdownBanner: false }, new Date(2026, 11, 20))).toEqual([]);
  });
});
