import { describe, it, expect } from "vitest";
import { DEFAULT_RATE_CONFIG, entryId, evaluateAttempt, formatWait, isRateLimitError, normalizeRateConfig, pruneEntries, rateLimitMessage } from "@/lib/rate-limit";

const rule = { max: 3, windowMin: 10 }; const T = 1_000_000_000_000;
describe("rate limit rules", () => {
  it("allows up to the limit, then blocks until the window ends", () => {
    let e: any = null;
    for (let i = 1; i <= 3; i++) { const r = evaluateAttempt(e, rule, T + i * 1000); expect(r.allowed).toBe(true); expect(r.count).toBe(i); e = { count: r.count, start: r.start, blockedUntil: r.blockedUntil }; }
    const r4 = evaluateAttempt(e, rule, T + 4000);
    expect(r4.allowed).toBe(false); expect(r4.newlyBlocked).toBe(true); expect(r4.retryAfterSec).toBe(597);
    e = { count: r4.count, start: r4.start, blockedUntil: r4.blockedUntil };
    const r5 = evaluateAttempt(e, rule, T + 60_000);
    expect(r5.allowed).toBe(false); expect(r5.newlyBlocked).toBe(false);
    expect(evaluateAttempt(e, rule, T + 11 * 60_000).allowed).toBe(true);
  });
  it("starts a fresh window after it has passed", () => {
    const r = evaluateAttempt({ count: 2, start: T, blockedUntil: 0 }, rule, T + 11 * 60_000);
    expect(r.allowed).toBe(true); expect(r.count).toBe(1);
  });
  it("formats waits in plain words", () => {
    expect(formatWait(1)).toBe("1 second"); expect(formatWait(45)).toBe("45 seconds"); expect(formatWait(125)).toBe("2 min 5 s"); expect(formatWait(900)).toBe("15 minutes"); expect(formatWait(3600)).toBe("1 hour"); expect(formatWait(5400)).toBe("1 h 30 min");
    expect(rateLimitMessage(120)).toContain("2 minutes");
  });
  it("recognises rate-limit errors", () => {
    expect(isRateLimitError({ status: 429 })).toBe(true); expect(isRateLimitError({ message: "email rate limit exceeded" })).toBe(true);
    expect(isRateLimitError({ code: "over_email_send_rate_limit" })).toBe(true); expect(isRateLimitError({ message: "Invalid login credentials" })).toBe(false); expect(isRateLimitError(null)).toBe(false);
  });
  it("normalises saved settings and keeps defaults", () => {
    expect(normalizeRateConfig(null)).toEqual(DEFAULT_RATE_CONFIG);
    const c = normalizeRateConfig({ enabled: false, rules: { login: { max: 0, windowMin: 99999, enabled: false } } });
    expect(c.enabled).toBe(false); expect(c.rules.login).toEqual({ enabled: false, max: 1, windowMin: 1440 }); expect(c.rules.signup.max).toBe(5);
  });
  it("prunes old, unblocked entries", () => {
    const mk = (id: string, last: number, blockedUntil = 0) => ({ id, action: "login" as const, email: "", ip: "", count: 1, start: last, blockedUntil, last });
    const out = pruneEntries({ a: mk("a", T - 2 * 86400000), b: mk("b", T - 2 * 86400000, T + 1000), c: mk("c", T - 1000) }, T);
    expect(Object.keys(out).sort()).toEqual(["b", "c"]); expect(entryId("login", " A@B.com ", "1.2.3.4")).toBe("login:a@b.com|1.2.3.4");
  });
});
