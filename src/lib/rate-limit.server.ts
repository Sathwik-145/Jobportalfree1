// @ts-nocheck
// Server side of the rate limits: counts attempts per person, blocks when over the limit, alerts the admin,
// and lets the admin reset, exempt or switch limits off. State lives in codexam_settings (no extra database setup).
import { getSetting, putSetting, sendGenericMails } from "@/lib/credential-mailer.server";
import { SYSTEM_TEMPLATES_KEY, resolveTemplate } from "@/lib/system-mail-templates";
import { ADMIN_EVENTS, adminEventEnabled, recordFeed } from "@/lib/admin-events";
import { DEFAULT_RATE_CONFIG, entryId, evaluateAttempt, formatWait, normalizeRateConfig, pruneEntries, type RateAction, type RateEntry } from "@/lib/rate-limit";

export const RATE_CONFIG_KEY = "rate_limit_config";
export const RATE_STATE_KEY = "rate_limit_state";
export const RATE_EXEMPT_KEY = "rate_limit_exempt";

export const clientIp = (request: Request) =>
  (request.headers.get("cf-connecting-ip") || request.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim().slice(0, 64);
const cleanEmail = (v: unknown) => String(v ?? "").trim().toLowerCase().slice(0, 254);
const safe = (v: unknown, n = 200) => String(v ?? "").replace(/[\[\]<>]/g, "").slice(0, n).trim();

export async function loadRateConfig(db: any) { return normalizeRateConfig(await getSetting(db, RATE_CONFIG_KEY, null)); }
export async function loadExempt(db: any): Promise<string[]> {
  const v = await getSetting<any>(db, RATE_EXEMPT_KEY, { keys: [] });
  return Array.isArray(v?.keys) ? v.keys.map((k: any) => String(k).toLowerCase()).slice(0, 200) : [];
}
async function loadState(db: any): Promise<Record<string, RateEntry>> {
  const v = await getSetting<any>(db, RATE_STATE_KEY, { entries: {} });
  return v?.entries && typeof v.entries === "object" ? v.entries : {};
}

/** Mails the admin addresses (same recipients as other alerts). Respects the admin's alert switches. */
export async function alertAdmin(db: any, request: Request, o: { who: string; email: string; details: string }) {
  try {
    const prefs = await getSetting<Record<string, boolean>>(db, "admin_notify", {});
    await recordFeed(db, { event: "rate_limited", who: o.who, email: o.email, details: o.details, dedupe: `${o.email}:${Date.now()}` });
    if (!adminEventEnabled(prefs, "rate_limited")) return;
    const general = await getSetting<any>(db, "general", {});
    const mailer = await getSetting<any>(db, "mailer", {});
    const brand = (await getSetting<any>(db, "exam_branding", {}))?.name || "CodeXam";
    const emails = new Set(["jobportalfreeofficial@gmail.com"]);
    if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(general?.supportEmail || "")) emails.add(String(general.supportEmail).toLowerCase());
    const routes = await getSetting<{ all?: string[]; events?: Record<string, string[]> }>(db, "admin_notify_recipients", {});
    for (const e of [...(routes?.all || []), ...(routes?.events?.rate_limited || [])]) if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) emails.add(String(e).toLowerCase());
    const tpl = resolveTemplate(await getSetting<any>(db, SYSTEM_TEMPLATES_KEY, {}), "admin_alert");
    const ev = ADMIN_EVENTS.rate_limited;
    const vars = { brand, who: o.who || "A visitor", action: ev.title, name: o.who || "—", email: o.email || "—", details: o.details, time: new Date().toUTCString(), link: `${new URL(request.url).origin}${ev.where}` };
    await sendGenericMails({ db, recipients: [...emails].map((e) => ({ email: e })), senderName: mailer?.senderName || brand, subject: tpl.subject, body: tpl.body, vars, source: "notify-rate_limited" });
  } catch (e) { console.error("rate-limit alert failed", e); }
}

/**
 * Counts one attempt. Returns { ok:true } or { ok:false, retryAfterSec }.
 * Exempt emails/addresses and a switched-off limit always pass.
 */
export async function checkRate(db: any, request: Request, action: RateAction, emailRaw: string) {
  const config = await loadRateConfig(db);
  const rule = config.rules[action];
  if (!config.enabled || !rule?.enabled) return { ok: true as const };
  const email = cleanEmail(emailRaw); const ip = clientIp(request);
  const exempt = await loadExempt(db);
  if ((email && exempt.includes(email)) || exempt.includes(ip.toLowerCase())) return { ok: true as const };
  const now = Date.now();
  const entries = pruneEntries(await loadState(db), now);
  const id = entryId(action, email, ip);
  const prev = entries[id] || null;
  const r = evaluateAttempt(prev, rule, now);
  entries[id] = { id, action, email, ip, count: r.count, start: r.start, blockedUntil: r.blockedUntil, last: now, alertedAt: prev?.alertedAt };
  if (!r.allowed && r.newlyBlocked) {
    entries[id].alertedAt = now;
    await putSetting(db, RATE_STATE_KEY, { entries });
    const what = RATE_LABEL[action] || action;
    await alertAdmin(db, request, { who: email || ip, email, details: `${what}: more than ${rule.max} attempts in ${rule.windowMin} min from address ${ip}. Blocked for ${formatWait(r.retryAfterSec)}. You can reset or lift the limit in Admin → Rate limits.` });
  } else await putSetting(db, RATE_STATE_KEY, { entries });
  return r.allowed ? { ok: true as const } : { ok: false as const, retryAfterSec: r.retryAfterSec };
}
const RATE_LABEL: Record<string, string> = { signup: "Creating accounts", login: "Signing in", verify_email: "Verification emails" };

/** The sign-in service itself said “rate limit exceeded”. Record it and tell the admin (at most once per person per 30 minutes). */
export async function reportServiceLimit(db: any, request: Request, emailRaw: string, detail: string) {
  const email = cleanEmail(emailRaw); const ip = clientIp(request); const now = Date.now();
  const entries = pruneEntries(await loadState(db), now);
  const id = entryId("supabase_limit", email, ip); const prev = entries[id];
  const recently = prev?.alertedAt && now - prev.alertedAt < 30 * 60000;
  entries[id] = { id, action: "supabase_limit", email, ip, count: (prev?.count || 0) + 1, start: prev?.start || now, blockedUntil: 0, last: now, alertedAt: recently ? prev.alertedAt : now, note: safe(detail, 160) };
  await putSetting(db, RATE_STATE_KEY, { entries });
  if (!recently) await alertAdmin(db, request, { who: email || ip, email, details: `The sign-in service reported “${safe(detail, 160) || "rate limit exceeded"}”. This limit is set in your Supabase project (Authentication → Rate Limits), not in this site, so it cannot be reset from here. Raising it there, or using your own email sender, removes the cause.` });
}

// ---- admin operations ----
export async function adminOverview(db: any) {
  const now = Date.now();
  const entries = Object.values(pruneEntries(await loadState(db), now)).sort((a: any, b: any) => b.last - a.last);
  return { config: await loadRateConfig(db), defaults: DEFAULT_RATE_CONFIG, entries, exempt: await loadExempt(db), now };
}
export async function adminResetEntry(db: any, id: string) { const e = await loadState(db); delete e[id]; await putSetting(db, RATE_STATE_KEY, { entries: e }); }
/** Reset everything for one email or address (all actions). */
export async function adminResetPerson(db: any, who: string) {
  const w = who.trim().toLowerCase(); const e = await loadState(db);
  for (const [id, v] of Object.entries(e)) if ((v as any).email === w || String((v as any).ip).toLowerCase() === w) delete e[id];
  await putSetting(db, RATE_STATE_KEY, { entries: e });
}
export async function adminResetAll(db: any) { await putSetting(db, RATE_STATE_KEY, { entries: {} }); }
export async function adminSetExempt(db: any, who: string, on: boolean) {
  const w = who.trim().toLowerCase().slice(0, 254); if (!w) return;
  const keys = new Set(await loadExempt(db)); on ? keys.add(w) : keys.delete(w);
  await putSetting(db, RATE_EXEMPT_KEY, { keys: [...keys].slice(0, 200) });
  if (on) await adminResetPerson(db, w);
}
export async function adminSaveConfig(db: any, raw: any) { const c = normalizeRateConfig(raw); await putSetting(db, RATE_CONFIG_KEY, c); return c; }
