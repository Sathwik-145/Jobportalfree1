import { createFileRoute } from "@tanstack/react-router";
import { mailAdminDb } from "@/lib/mail-auth.server";
import { adminOrServerDb, hasServerKey } from "@/lib/credential-mailer.server";
import { adminOverview, adminResetAll, adminResetEntry, adminResetPerson, adminSaveConfig, adminSetExempt } from "@/lib/rate-limit.server";

/** Admin only: see who is limited, reset a person, exempt a person, change or switch off the limits. */
export const Route = createFileRoute("/api/public/rate-limits")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const adminDb = await mailAdminDb(request);
        if (!adminDb) return Response.json({ error: "Admin sign-in required" }, { status: 401 });
        let body: any;
        try { body = await request.json(); } catch { return Response.json({ error: "Bad request" }, { status: 400 }); }
        const db = adminOrServerDb(adminDb);
        try {
          switch (body?.op) {
            case "list": break;
            case "reset": await adminResetEntry(db, String(body.id || "").slice(0, 300)); break;
            case "reset-person": await adminResetPerson(db, String(body.who || "")); break;
            case "reset-all": await adminResetAll(db); break;
            case "exempt": await adminSetExempt(db, String(body.who || ""), body.on !== false); break;
            case "config": await adminSaveConfig(db, body.config); break;
            default: return Response.json({ error: "Unknown operation" }, { status: 400 });
          }
          return Response.json({ ...(await adminOverview(db)), serverKey: hasServerKey() });
        } catch (e: any) { return Response.json({ error: String(e?.message || e) }, { status: 500 }); }
      },
    },
  },
});
