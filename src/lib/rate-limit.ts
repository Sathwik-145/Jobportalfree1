// Shared by browser and server (no imports): rules for the sign-up / sign-in / verification-mail rate limits.
export type RateAction = 'signup' | 'login' | 'verify_email';
export const RATE_ACTIONS: { id: RateAction; label: string; hint: string }[] = [
  { id: 'signup', label: 'Creating accounts', hint: 'Attempts to create an account from one person (email + device address).' },
  { id: 'login', label: 'Signing in', hint: 'Sign-in attempts from one person (email + device address).' },
  { id: 'verify_email', label: 'Verification emails', hint: 'How often the “verify your email” mail can be requested for one email address.' },
];
export interface RateRule { enabled: boolean; max: number; windowMin: number }
export interface RateConfig { enabled: boolean; rules: Record<RateAction, RateRule> }
export const DEFAULT_RATE_CONFIG: RateConfig = {
  enabled: true,
  rules: { signup: { enabled: true, max: 5, windowMin: 60 }, login: { enabled: true, max: 10, windowMin: 15 }, verify_email: { enabled: true, max: 3, windowMin: 10 } },
};
const clamp = (v: unknown, lo: number, hi: number, d: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };
export function normalizeRateConfig(raw: any): RateConfig {
  const r = raw && typeof raw === 'object' ? raw : {};
  const rules = {} as Record<RateAction, RateRule>;
  for (const a of RATE_ACTIONS) {
    const d = DEFAULT_RATE_CONFIG.rules[a.id]; const v = r.rules?.[a.id] || {};
    rules[a.id] = { enabled: v.enabled !== false, max: clamp(v.max, 1, 1000, d.max), windowMin: clamp(v.windowMin, 1, 1440, d.windowMin) };
  }
  return { enabled: r.enabled !== false, rules };
}

export interface RateEntry { id: string; action: RateAction | 'supabase_limit'; email: string; ip: string; count: number; start: number; blockedUntil: number; last: number; alertedAt?: number; note?: string }

/** Counts one more attempt. Returns whether it is allowed and, if not, how long to wait. */
export function evaluateAttempt(prev: Pick<RateEntry, 'count' | 'start' | 'blockedUntil'> | null, rule: Pick<RateRule, 'max' | 'windowMin'>, now: number) {
  const windowMs = rule.windowMin * 60000;
  if (prev && prev.blockedUntil > now) return { allowed: false, count: prev.count, start: prev.start, blockedUntil: prev.blockedUntil, retryAfterSec: Math.ceil((prev.blockedUntil - now) / 1000), newlyBlocked: false };
  let count = 1; let start = now;
  if (prev && now - prev.start < windowMs) { count = prev.count + 1; start = prev.start; }
  if (count > rule.max) { const blockedUntil = start + windowMs; return { allowed: false, count, start, blockedUntil, retryAfterSec: Math.max(1, Math.ceil((blockedUntil - now) / 1000)), newlyBlocked: true }; }
  return { allowed: true, count, start, blockedUntil: 0, retryAfterSec: 0, newlyBlocked: false };
}

export function formatWait(sec: number): string {
  const s = Math.max(1, Math.round(sec));
  if (s < 60) return `${s} second${s === 1 ? '' : 's'}`;
  const m = Math.floor(s / 60), r = s % 60;
  if (m < 60) return r && m < 10 ? `${m} min ${r} s` : `${m} minute${m === 1 ? '' : 's'}`;
  const h = Math.floor(m / 60), mm = m % 60; return mm ? `${h} h ${mm} min` : `${h} hour${h === 1 ? '' : 's'}`;
}
/** True for “rate limit exceeded” style errors from the sign-in service or our own server. */
export function isRateLimitError(err: any): boolean {
  if (!err) return false;
  const status = Number(err.status ?? err.statusCode);
  return status === 429 || /rate.?limit|too many (requests|attempts)|over_(email|request|sms)_send_rate_limit|email rate/i.test(`${err.code || ''} ${err.message || err.error || ''}`);
}
export const rateLimitMessage = (waitSec?: number) => `Too many attempts. Please wait ${waitSec ? formatWait(waitSec) : 'a few minutes'} and try again.`;

export const entryId = (action: string, email: string, ip: string) => `${action}:${email.trim().toLowerCase()}|${ip}`;
/** Entries older than a day that are not blocked are dropped; at most `cap` newest kept. */
export function pruneEntries(entries: Record<string, RateEntry>, now: number, cap = 300) {
  const live = Object.values(entries).filter(e => e.blockedUntil > now || now - e.last < 86400000).sort((a, b) => b.last - a.last).slice(0, cap);
  return Object.fromEntries(live.map(e => [e.id, e]));
}
