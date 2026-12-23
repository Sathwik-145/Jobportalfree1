import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { serverDb, getSetting, putSetting } from "@/lib/credential-mailer.server";

/**
 * Called by the student's exam screens every ~30 seconds. Stores a live snapshot (who, which test, progress, answers so far)
 * in codexam_settings key "exam_live:<student>:<exam>" for the admin's Live proctoring and Reports.
 * The student and test must exist; the snapshot is size-limited and only ever overwrites that student's own record.
 */
const num = z.number().int().min(0).max(100000);
const schema = z.object({
  studentId: z.string().min(1).max(128), examId: z.string().min(1).max(128),
  section: z.string().max(20).optional(), tabSwitches: num.optional(), finished: z.boolean().optional(),
  answers: z.object({ mcq: z.record(z.string(), z.number()).default({}), writing: z.record(z.string(), z.string()).default({}), fib: z.record(z.string(), z.array(z.string().max(500)).max(30)).default({}) }).default({ mcq: {}, writing: {}, fib: {} }),
  code: z.record(z.string(), z.object({ language: z.string().max(20), code: z.string().max(20000) })).default({}),
});
const known = new Map<string, number>();

export const Route = createFileRoute("/api/public/exam-heartbeat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let input: z.infer<typeof schema>;
        try { const t = await request.text(); if (t.length > 150000) throw 0; input = schema.parse(JSON.parse(t)); }
        catch { return Response.json({ error: "Invalid request" }, { status: 400 }); }
        try {
          const db = serverDb();
          const seen = known.get(input.studentId);
          if (!seen || Date.now() - seen > 600000) {
            const { data: st } = await db.from("students").select("id,name,email").eq("id", input.studentId).maybeSingle();
            if (!st) return Response.json({ error: "Unknown student" }, { status: 404 });
            known.set(input.studentId, Date.now());
          }
          const key = `exam_live:${input.studentId}:${input.examId}`;
          const prev = await getSetting<any>(db, key, null);
          const now = new Date().toISOString();
          const counts = { mcq: Object.keys(input.answers.mcq).length, writing: Object.values(input.answers.writing).filter(v => v.trim()).length, fib: Object.values(input.answers.fib).filter(a => a.some(x => x.trim())).length, code: Object.values(input.code).filter(c => c.code.trim()).length };
          await putSetting(db, key, {
            studentId: input.studentId, examId: input.examId, startedAt: prev?.startedAt || now, lastSeen: now,
            section: input.section || prev?.section || "", tabSwitches: input.tabSwitches ?? prev?.tabSwitches ?? 0,
            finished: input.finished === true || (prev?.finished === true && input.finished !== false), finishedAt: input.finished ? now : prev?.finishedAt || null,
            counts, answers: input.answers, code: input.code,
          });
          return Response.json({ ok: true });
        } catch (e) { console.error("exam-heartbeat failed", e); return Response.json({ ok: false }); }
      },
    },
  },
});
