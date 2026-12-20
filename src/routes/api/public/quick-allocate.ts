import { createFileRoute } from "@tanstack/react-router";
import { mailAdminDb } from "@/lib/mail-auth.server";
import { localToIso, adminOrServerDb } from "@/lib/credential-mailer.server";
import { ApprovalError } from "@/lib/registration-approval.server";
import { quickAllocate } from "@/lib/quick-allocate.server";

/** Admin-only. Gives a test to people by email: preview first (preview:true), then the real run that creates logins and sends the mail. */
export const Route = createFileRoute("/api/public/quick-allocate")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const adminDb = await mailAdminDb(request);
        if (!adminDb) return Response.json({ error: "Admin sign-in required" }, { status: 401 });
        let body: any;
        try { body = await request.json(); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
        const tz = Number.isFinite(Number(body?.tzOffsetMinutes)) ? Number(body.tzOffsetMinutes) : 330;
        try {
          const res = await quickAllocate(adminOrServerDb(adminDb), {
            peopleText: typeof body?.people === "string" ? body.people.slice(0, 20000) : "",
            examId: typeof body?.examId === "string" ? body.examId.slice(0, 80) : "",
            randomMcq: body?.randomMcq === true,
            startIso: localToIso(typeof body?.startAt === "string" ? body.startAt : "", tz),
            bufferMinutes: body?.bufferMinutes, tz,
            templateId: typeof body?.templateId === "string" ? body.templateId.slice(0, 60) : undefined,
            loginUrl: typeof body?.loginUrl === "string" && /^https?:\/\//.test(body.loginUrl) ? body.loginUrl.slice(0, 200) : "",
            sendEmail: body?.sendEmail !== false, preview: body?.preview === true,
          });
          return Response.json(res);
        } catch (e: any) {
          return Response.json({ error: String(e?.message || e) }, { status: e instanceof ApprovalError ? e.status : 500 });
        }
      },
    },
  },
});
