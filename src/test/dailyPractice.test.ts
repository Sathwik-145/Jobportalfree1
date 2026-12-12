import { describe, it, expect } from "vitest";
import { BANK, EMPTY_STATE, pickDaily, recordDay } from "@/lib/dailyPractice";
describe("daily practice", () => {
  it("every question has a valid answer index", () => { for (const q of BANK) { expect(q.answer).toBeGreaterThanOrEqual(0); expect(q.answer).toBeLessThan(q.options.length); } });
  it("ids are unique", () => { expect(new Set(BANK.map((q) => q.id)).size).toBe(BANK.length); });
  it("same day gives the same questions, another day differs", () => {
    const a = pickDaily(new Date(2026, 11, 12)).map((q) => q.id), b = pickDaily(new Date(2026, 11, 12)).map((q) => q.id), c = pickDaily(new Date(2026, 11, 13)).map((q) => q.id);
    expect(a).toEqual(b); expect(a).not.toEqual(c); expect(new Set(a).size).toBe(5);
  });
  it("builds a streak on consecutive days and resets after a gap", () => {
    let s = recordDay(EMPTY_STATE, new Date(2026, 11, 10), 4, 5);
    s = recordDay(s, new Date(2026, 11, 11), 3, 5); expect(s.streak).toBe(2);
    expect(recordDay(s, new Date(2026, 11, 11), 5, 5)).toBe(s);
    s = recordDay(s, new Date(2026, 11, 14), 5, 5); expect(s.streak).toBe(1); expect(s.best).toBe(2);
  });
});
