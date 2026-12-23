import { createFileRoute } from "@tanstack/react-router";
import { mailAdminDb } from "@/lib/mail-auth.server";
import { adminOrServerDb } from "@/lib/credential-mailer.server";
import { FEED_PREFIX } from "@/lib/admin-events";

/** Admin only. { } lists the latest alerts; { clear: true } empties the list. */
export const Route = createFileRoute("/api/public/admin-feed")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const adminDb = await mailAdminDb(request);
        if (!adminDb) return Response.json({ error: "Admin sign-in required" }, { status: 401 });
        let body: any = {};
        try { body = await request.json(); } catch { /* defaults */ }
        const db = adminOrServerDb(adminDb);
        if (body?.clear === true) {
          const { error } = await db.from("codexam_settings").delete().like("key", `${FEED_PREFIX}%`);
          return error ? Response.json({ error: error.message }, { status: 500 }) : Response.json({ ok: true });
        }
        const { data, error } = await db.from("codexam_settings").select("key,value").like("key", `${FEED_PREFIX}%`).limit(1000);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        const rows = (data || []).map((r: any) => ({ id: r.key, ...r.value })).filter((v: any) => v?.at)
          .sort((a: any, b: any) => String(b.at).localeCompare(String(a.at))).slice(0, 200);
        return Response.json({ rows });
      },
    },
  },
});
