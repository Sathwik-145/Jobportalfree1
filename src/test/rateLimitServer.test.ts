import { describe, it, expect, vi, beforeEach } from "vitest";

const store: Record<string, any> = {};
const sent: any[] = [];
vi.mock("@/lib/credential-mailer.server", () => ({
  getSetting: async (_db: any, key: string, fb: any) => (key in store ? store[key] : fb),
  putSetting: async (_db: any, key: string, value: any) => { store[key] = JSON.parse(JSON.stringify(value)); },
  sendGenericMails: async (o: any) => { sent.push(o); return { sent: 1, failed: [] }; },
}));
import { checkRate, adminSetExempt, adminResetPerson, reportServiceLimit, adminOverview, adminSaveConfig } from "@/lib/rate-limit.server";

const req = (ip = "1.1.1.1") => new Request("https://site.test/api", { headers: { "cf-connecting-ip": ip } });
describe("rate limiter (server)", () => {
  beforeEach(() => { for (const k of Object.keys(store)) delete store[k]; sent.length = 0; });
  it("blocks after the limit, alerts the admin once, then a reset lets the person in", async () => {
    for (let i = 0; i < 3; i++) expect((await checkRate({}, req(), "verify_email", "A@x.com")).ok).toBe(true);
    const blocked: any = await checkRate({}, req(), "verify_email", "a@x.com");
    expect(blocked.ok).toBe(false); expect(blocked.retryAfterSec).toBeGreaterThan(0);
    expect(sent).toHaveLength(1); expect(sent[0].vars.details).toContain("Blocked for");
    await checkRate({}, req(), "verify_email", "a@x.com"); expect(sent).toHaveLength(1);
    await adminResetPerson({}, "a@x.com");
    expect((await checkRate({}, req(), "verify_email", "a@x.com")).ok).toBe(true);
  });
  it("keeps other people unaffected", async () => {
    for (let i = 0; i < 4; i++) await checkRate({}, req(), "verify_email", "a@x.com");
    expect((await checkRate({}, req("2.2.2.2"), "verify_email", "a@x.com")).ok).toBe(true);
    expect((await checkRate({}, req(), "verify_email", "b@x.com")).ok).toBe(true);
  });
  it("an exempt email is never blocked, and removing the exemption applies limits again", async () => {
    await adminSetExempt({}, "vip@x.com", true);
    for (let i = 0; i < 10; i++) expect((await checkRate({}, req(), "verify_email", "vip@x.com")).ok).toBe(true);
    await adminSetExempt({}, "vip@x.com", false);
    let ok = true; for (let i = 0; i < 5; i++) ok = (await checkRate({}, req(), "verify_email", "vip@x.com")).ok; expect(ok).toBe(false);
  });
  it("switching limits off, or changing the number, takes effect", async () => {
    await adminSaveConfig({}, { enabled: false });
    for (let i = 0; i < 20; i++) expect((await checkRate({}, req(), "signup", "z@x.com")).ok).toBe(true);
    await adminSaveConfig({}, { enabled: true, rules: { signup: { enabled: true, max: 1, windowMin: 5 } } });
    expect((await checkRate({}, req("3.3.3.3"), "signup", "y@x.com")).ok).toBe(true);
    expect((await checkRate({}, req("3.3.3.3"), "signup", "y@x.com")).ok).toBe(false);
  });
  it("records the sign-in service limit and alerts only once per half hour", async () => {
    await reportServiceLimit({}, req(), "c@x.com", "email rate limit exceeded");
    await reportServiceLimit({}, req(), "c@x.com", "email rate limit exceeded");
    expect(sent).toHaveLength(1);
    const o: any = await adminOverview({});
    expect(o.entries[0].action).toBe("supabase_limit"); expect(o.entries[0].count).toBe(2);
  });
  it("does not alert when the admin switched this alert off", async () => {
    store.admin_notify = { rate_limited: false };
    for (let i = 0; i < 5; i++) await checkRate({}, req(), "verify_email", "q@x.com");
    expect(sent).toHaveLength(0);
  });
});
