import { createFileRoute } from "@tanstack/react-router";
import { getSetting, sendGenericMails } from "@/lib/credential-mailer.server";
import { mailAdminDb } from "@/lib/mail-auth.server";
import { SYSTEM_TEMPLATES_KEY, resolveTemplate } from "@/lib/system-mail-templates";
import { checkRate } from "@/lib/rate-limit.server";
import { rateLimitMessage } from "@/lib/rate-limit";
import { recordFeed } from "@/lib/admin-events";
import { logVerify } from "@/lib/verify-log.server";

// Sends the "verify your email" link for a brand-new sign-up.
// The token is only returned by the database when the server's private key matches.
// Signed-in admins get the exact reason when nothing is sent; the public only sees ok.
export const Route = createFileRoute("/api/public/send-verification")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: any;
        try { body = await request.json(); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
        const email = String(body?.email || "").trim().toLowerCase().slice(0, 255);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Response.json({ error: "Invalid email" }, { status: 400 });
        if (!process.env["BREVO_API_KEY"]) {
          // Tell the admin (in the Notifications list) why mail is not going out; the visitor only gets a generic code.
          const { serverDb: sdb } = await import("@/lib/credential-mailer.server");
          await recordFeed(sdb(), { event: "verify_mail_failed", who: email, email, details: "BREVO_API_KEY is not set in Cloudflare, so no emails can be sent. Approve this person in Admin > Users.", dedupe: `${email}:${Date.now()}` });
          await logVerify(sdb(), { email, status: "not_configured", detail: "BREVO_API_KEY is not set in Cloudflare (Settings > Variables and Secrets), so nothing can be sent." });
          return Response.json({ error: "mail_failed", message: "BREVO_API_KEY is not set on the server" }, { status: 500 });
        }

        // serverDb sends the website server header so the database hands out the token only to this server.
        const { serverDb } = await import("@/lib/credential-mailer.server");
        const db = serverDb();
        const isAdmin = !!(await mailAdminDb(request));
        if (!isAdmin) {
          const limit = await checkRate(db, request, "verify_email", email).catch(() => ({ ok: true as const }));
          if (!limit.ok) return Response.json({ error: "rate_limited", retryAfterSec: limit.retryAfterSec, message: rateLimitMessage(limit.retryAfterSec) }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } });
        }
        let { data: token, error: rpcError } = await db.rpc("pending_verify_token", { _email: email });
        if (!token) {
          // Fallback: read (or create) the link straight from the profile, so old accounts and a missing database function still work.
          try {
            const { data: prof } = await db.from("profiles").select("user_id, verify_token, email_verified").ilike("email", email).maybeSingle();
            if (prof && prof.email_verified === false) {
              token = prof.verify_token;
              if (!token) {
                const fresh = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
                const { error: upErr } = await db.from("profiles").update({ verify_token: fresh }).eq("user_id", prof.user_id);
                if (!upErr) token = fresh;
              }
              if (token) rpcError = null;
            }
          } catch { /* keep the original result */ }
        }
        if (rpcError) {
          console.error("pending_verify_token failed:", rpcError.message);
          await recordFeed(db, { event: "verify_mail_failed", who: email, email, details: `Database error: ${rpcError.message}. Run the latest database scripts in Supabase.`, dedupe: `${email}:${Date.now()}` });
          await logVerify(db, { email, status: "db_error", detail: rpcError.message });
          return Response.json({ error: isAdmin ? `Database error: ${rpcError.message}` : "mail_failed" }, { status: 500 });
        }
        if (!token) {
          const { hasServerKey } = await import("@/lib/credential-mailer.server");
          const why = hasServerKey()
            ? "The database gave no link: the account is already verified, is older than 1 day, or does not exist."
            : "The database gave no link: the account is already verified, older than 1 day, or does not exist. The server is also not linked (no SUPABASE_SERVICE_ROLE_KEY): add that key in Cloudflare, or add CRON_SECRET and link the server in Portal settings, then redeploy.";
          let facts = "";
          try {
            const { data: pr, error: pe } = await db.from("profiles").select("email_verified, created_at").ilike("email", email).maybeSingle();
            facts = pe ? ` Profile lookup failed: ${pe.message}.` : pr ? ` Profile found: verified=${pr.email_verified}, created ${pr.created_at}.` : " No profile row exists for this email (the sign-up may not have been saved, or the server cannot read profiles).";
          } catch { /* diagnostics only */ }
          await logVerify(db, { email, status: "no_link", detail: why + facts });
          if (!isAdmin) return Response.json({ ok: true }); // don't reveal anything to the public
          return Response.json({ error: "No link was sent. This account is already verified or was created more than 1 day ago." }, { status: 409 });
        }

        const origin = new URL(request.url).origin;
        const link = `${origin}/verify-email?token=${token}`;
        const tpl = resolveTemplate(await getSetting<any>(db, SYSTEM_TEMPLATES_KEY, {}), "verify_email");
        const r = await sendGenericMails({ db, recipients: [{ email }], subject: tpl.subject, body: tpl.body, vars: { link }, source: "verify-email" });
        await logVerify(db, { email, status: r.sent ? "sent" : "failed", detail: r.sent ? "Handed to Brevo (the mail provider accepted it). If it is not in the inbox, check spam and the sender in Brevo." : (r.failed[0]?.error || "Brevo did not accept the email") });
        if (!r.sent) {
          const reason = r.failed[0]?.error || "Brevo did not accept the email";
          console.error("Verify email failed:", reason);
          await recordFeed(db, { event: "verify_mail_failed", who: email, email, details: `${reason}. Approve this person in Admin > Users, or fix the Brevo key / verified sender.`, dedupe: `${email}:${Date.now()}` });
          return Response.json({ error: isAdmin ? reason : "mail_failed" }, { status: 502 });
        }
        return Response.json({ ok: true });
      },
    },
  },
});
