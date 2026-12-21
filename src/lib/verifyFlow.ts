/** Helpers for the "verify your email, then you are signed in automatically" flow. */
const CHANNEL = "jpf-email-verified";

/** Tells other open tabs of this browser that an email link was just confirmed. */
export function announceVerified() {
  try { const c = new BroadcastChannel(CHANNEL); c.postMessage("verified"); c.close(); } catch {}
}
/** Runs `cb` when another tab confirms an email link. Returns an unsubscribe function. */
export function onVerified(cb: () => void) {
  try { const c = new BroadcastChannel(CHANNEL); c.onmessage = () => cb(); return () => c.close(); } catch { return () => {}; }
}

/** A button target for opening the person's inbox, based on the email domain. */
export function inboxLink(email: string): { label: string; href: string } | null {
  const d = String(email).split("@")[1]?.toLowerCase() || "";
  if (/^(gmail|googlemail)\./.test(d)) return { label: "Open Gmail", href: "https://mail.google.com/mail/u/0/#search/from%3A(jobportalfree)+in%3Aanywhere" };
  if (/^(outlook|hotmail|live|msn)\./.test(d)) return { label: "Open Outlook", href: "https://outlook.live.com/mail/0/" };
  if (/^yahoo\./.test(d)) return { label: "Open Yahoo Mail", href: "https://mail.yahoo.com/" };
  if (/^(icloud|me)\./.test(d)) return { label: "Open iCloud Mail", href: "https://www.icloud.com/mail" };
  return null;
}
/** Seconds left before the resend button works again. */
export const resendWait = (lastSentAt: number, now: number, cooldownSec = 60) => Math.max(0, Math.ceil(cooldownSec - (now - lastSentAt) / 1000));
