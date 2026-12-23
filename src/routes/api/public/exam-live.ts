import { createFileRoute } from "@tanstack/react-router";
import { mailAdminDb } from "@/lib/mail-auth.server";
import { adminOrServerDb } from "@/lib/credential-mailer.server";

/** Admin only. Lists the live snapshots students send while taking a test. { full: true } also returns answers and code. */
export const Route = createFileRoute("/api/public/exam-live")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const adminDb = await mailAdminDb(request);
        if (!adminDb) return Response.json({ error: "Admin sign-in required" }, { status: 401 });
        let body: any = {};
        try { body = await request.json(); } catch { /* defaults */ }
        const db = adminOrServerDb(adminDb);
        const { data, error } = await db.from("codexam_settings").select("key,value").like("key", "exam_live:%").limit(1000);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        const since = Date.now() - 14 * 86400000;
        const rows = (data || []).map((r: any) => r.value).filter((v: any) => v?.studentId && Date.parse(v.lastSeen || "") > since)
          .sort((a: any, b: any) => String(b.lastSeen).localeCompare(String(a.lastSeen)))
          .map((v: any) => body?.full ? v : { ...v, answers: undefined, code: undefined });
        return Response.json({ now: Date.now(), rows });
      },
    },
  },
});
