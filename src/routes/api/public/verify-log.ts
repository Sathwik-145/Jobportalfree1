import { createFileRoute } from "@tanstack/react-router";
import { mailAdminDb } from "@/lib/mail-auth.server";
import { adminOrServerDb, getSetting, sendGenericMails } from "@/lib/credential-mailer.server";
import { VERIFY_LOG_KEY, logVerify } from "@/lib/verify-log.server";

/** Admin only. {} lists recent verification mails. { test: "me@x.com" } sends a test mail and returns the exact result. { clear: true } empties the list. */
export const Route = createFileRoute("/api/public/verify-log")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const adminDb = await mailAdminDb(request);
        if (!adminDb) return Response.json({ error: "Admin sign-in required" }, { status: 401 });
        const db = adminOrServerDb(adminDb);
        let body: any = {};
        try { body = await request.json(); } catch { /* defaults */ }
        if (body?.clear === true) {
          const { putSetting } = await import("@/lib/credential-mailer.server");
          await putSetting(db, VERIFY_LOG_KEY, []);
          return Response.json({ ok: true });
        }
        if (typeof body?.test === "string") {
          const to = body.test.trim().toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) return Response.json({ error: "Enter a valid email" }, { status: 400 });
          if (!process.env["BREVO_API_KEY"]) return Response.json({ ok: false, error: "BREVO_API_KEY is not set in Cloudflare." });
          const r = await sendGenericMails({ db, recipients: [{ email: to }], subject: "Test email from your site", body: "If you can read this, email sending works.", source: "verify-test" });
          const err = r.failed[0]?.error;
          await logVerify(db, { email: to, status: r.sent ? "sent" : "failed", detail: `Test mail. ${r.sent ? "Accepted by Brevo." : err || "Rejected"}` });
          return Response.json({ ok: r.sent > 0, error: err });
        }
        const rows = await getSetting<any[]>(db, VERIFY_LOG_KEY, []);
        return Response.json({ rows, brevoKey: !!process.env["BREVO_API_KEY"], sender: process.env["BREVO_SENDER_EMAIL"] || "" });
      },
    },
  },
});
