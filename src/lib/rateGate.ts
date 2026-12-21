import { isRateLimitError, rateLimitMessage } from "@/lib/rate-limit";

/** Asks the server whether this person may try again now. Fails open: if the check cannot be reached, people are not blocked. */
export async function rateGate(action: "signup" | "login", email: string): Promise<{ ok: true } | { ok: false; message: string; retryAfterSec: number }> {
  try {
    const r = await fetch("/api/public/rate-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, email }) });
    if (r.status !== 429) return { ok: true };
    const j = await r.json().catch(() => ({}));
    const retryAfterSec = Number(j?.retryAfterSec) || 60;
    return { ok: false, retryAfterSec, message: j?.message || rateLimitMessage(retryAfterSec) };
  } catch { return { ok: true }; }
}

/** If the sign-in service itself reports “rate limit exceeded”, tell the admin and return a friendly message (otherwise null). */
export function serviceLimitMessage(err: any, email: string): string | null {
  if (!isRateLimitError(err)) return null;
  try { void fetch("/api/public/rate-check", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "report", email, detail: String(err?.message || err?.code || "rate limit exceeded").slice(0, 200) }) }); } catch {}
  return "Too many attempts right now. Please wait a few minutes and try again. The site admin has been told.";
}
