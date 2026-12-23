import { createFileRoute } from "@tanstack/react-router";
import { serverDb, hasServerKey } from "@/lib/credential-mailer.server";
import { checkRate } from "@/lib/rate-limit.server";
import { rateLimitMessage } from "@/lib/rate-limit";

/**
 * Public. First step of creating an account.
 * Counts the attempt against the sign-up limit (429 when over it). If the server has its private database key,
 * the account is created here without the sign-in service sending its own email, which is what triggers
 * “email rate limit exceeded”. Without the key it answers { mode: "client" } and the page creates the account itself.
 */
export const Route = createFileRoute("/api/public/signup")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let body: any;
        try { const t = await request.text(); if (t.length > 6000) throw 0; body = JSON.parse(t); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
        const email = String(body?.email || "").trim().toLowerCase().slice(0, 254);
        const password = String(body?.password || "");
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return Response.json({ error: "Enter a valid email address." }, { status: 400 });
        if (password.length < 6 || password.length > 200) return Response.json({ error: "Password must be at least 6 characters." }, { status: 400 });
        const db = serverDb();
        try {
          const limit = await checkRate(db, request, "signup", email);
          if (!limit.ok) return Response.json({ error: "rate_limited", retryAfterSec: limit.retryAfterSec, message: rateLimitMessage(limit.retryAfterSec) }, { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } });
        } catch (e) { console.error("signup rate check failed", e); }
        if (!hasServerKey()) return Response.json({ mode: "client" });
        const clip = (v: unknown, n: number) => String(v ?? "").slice(0, n);
        const { error } = await db.auth.admin.createUser({
          email, password, email_confirm: true,
          user_metadata: { full_name: clip(body?.fullName, 120), phone: clip(body?.phone, 30), college: clip(body?.college, 160), degree: clip(body?.degree, 120) },
        });
        if (error) {
          if (/already|registered|exists/i.test(error.message)) {
            // Registered earlier but never clicked the link: take them to the waiting screen (a new link is sent) instead of a dead end.
            const { data: prof } = await db.from("profiles").select("email_verified").ilike("email", email).maybeSingle();
            if (prof && prof.email_verified === false) return Response.json({ mode: "pending" });
          }
          if (/already|registered|exists/i.test(error.message)) return Response.json({ error: "This email is already registered. Try logging in instead." }, { status: 409 });
          console.error("admin createUser failed:", error.message);
          return Response.json({ mode: "client" }); // fall back to the normal sign-up
        }
        return Response.json({ mode: "created" });
      },
    },
  },
});
