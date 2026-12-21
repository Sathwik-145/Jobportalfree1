import { createFileRoute } from "@tanstack/react-router";
import { serverDb } from "@/lib/credential-mailer.server";
import { checkRate, reportServiceLimit } from "@/lib/rate-limit.server";
import { rateLimitMessage } from "@/lib/rate-limit";

/**
 * Public. Called by the sign-up and sign-in pages before they talk to the sign-in service.
 * { action: "signup" | "login", email }  → counts the attempt; 429 when over the limit.
 * { action: "report", email, detail }    → the sign-in service said “rate limit exceeded”; the admin is told.
 */
export const Route = createFileRoute("/api/public/rate-check")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: any;
        try { const t = await request.text(); if (t.length > 2000) throw 0; body = JSON.parse(t); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
        const email = String(body?.email || "").slice(0, 254);
        try {
          const db = serverDb();
          if (body?.action === "report") { await reportServiceLimit(db, request, email, String(body?.detail || "")); return Response.json({ ok: true }); }
          if (body?.action !== "signup" && body?.action !== "login") return Response.json({ error: "Unknown action" }, { status: 400 });
          const r = await checkRate(db, request, body.action, email);
          if (r.ok) return Response.json({ ok: true });
          return Response.json({ error: "rate_limited", retryAfterSec: r.retryAfterSec, message: rateLimitMessage(r.retryAfterSec) }, { status: 429, headers: { "Retry-After": String(r.retryAfterSec) } });
        } catch (e) {
          console.error("rate-check failed", e);
          return Response.json({ ok: true }); // never block people because the limiter itself failed
        }
      },
    },
  },
});
