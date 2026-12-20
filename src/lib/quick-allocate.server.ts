// @ts-nocheck
// "Quick test allocation": give a test to people by email. Creates their student login, opens a personal
// start window (default: now, 30 minutes) and emails the login. With preview=true nothing is changed or sent.
import { assignTests, getSetting, sendCredentialMails, fill } from "@/lib/credential-mailer.server";
import { ApprovalError } from "@/lib/registration-approval.server";
import { ALLOCATION_KEY, normalizeAllocation } from "@/exam/lib/testAllocation";
import { readPasswords, writePassword } from "@/exam/lib/credentialStore";
import { DEFAULT_TEMPLATES } from "@/exam/lib/mailTemplates";
import { renderMail, scheduledExamVars } from "@/exam/lib/mailContent";
import { allocatable, parsePeople, pickRandomMcqExam, mcqOnlyExams, resolveWindow } from "@/exam/lib/quickAllocation";

const genPassword = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");

export interface QuickOptions {
  peopleText: string; examId?: string; randomMcq?: boolean; startIso?: string | null; bufferMinutes?: unknown;
  tz?: number; templateId?: string; loginUrl?: string; sendEmail?: boolean; preview?: boolean;
}

export async function quickAllocate(db: any, o: QuickOptions) {
  const { people, invalid } = parsePeople(o.peopleText);
  if (!people.length) throw new ApprovalError(invalid.length ? `No valid email found (${invalid.slice(0, 3).join(", ")}).` : "Enter at least one email address.");
  const tz = Number.isFinite(Number(o.tz)) ? Number(o.tz) : 330;
  const alloc = normalizeAllocation(await getSetting(db, ALLOCATION_KEY, null));
  const win = resolveWindow({ startIso: o.startIso, bufferMinutes: o.bufferMinutes });

  const { data: examRows, error: eErr } = await db.from("exams").select("id,title,status,question_ids,mcq_ids,writing_ids,fib_ids,exam_duration_minutes");
  if (eErr) throw new Error(`Could not read tests: ${eErr.message}`);
  const exams = examRows || [];
  let fixed: any = null;
  if (o.randomMcq) {
    if (!mcqOnlyExams(exams).length) throw new ApprovalError("No published MCQ-only tests found. Publish an MCQ test (or use Add SQL tests, then start one).");
  } else {
    fixed = exams.find((e: any) => e.id === o.examId);
    if (!fixed) throw new ApprovalError("Choose a test.");
    if (!allocatable(fixed)) throw new ApprovalError(fixed.status === "draft" ? "That test is still a draft. Start or schedule it first." : "That test has no questions.");
  }

  const general = await getSetting(db, "general", {});
  const tid = o.templateId || alloc.approvalTemplateId || "credentials";
  const tpl = (general.templates || []).find((t: any) => t.id === tid) || DEFAULT_TEMPLATES.find((t) => t.id === tid) || DEFAULT_TEMPLATES.find((t) => t.id === "credentials");
  const loginUrl = o.loginUrl || "";
  const existingByEmail: Record<string, any> = {};
  for (const p of people) {
    const { data } = await db.from("students").select("id,name,email").ilike("email", p.email).limit(1);
    if (data?.[0]) existingByEmail[p.email] = data[0];
  }
  const pick = (i: number) => fixed || pickRandomMcqExam(exams);

  if (o.preview) {
    const passwords = await readPasswords(db, Object.values(existingByEmail).map((s: any) => s.id));
    const items = people.map((p, i) => {
      const exam = pick(i); const ex = existingByEmail[p.email];
      const vars = { name: p.name, email: p.email, password: ex ? passwords[ex.id] || "(saved password)" : "(generated when you approve)", loginUrl, ...(/^https?:\/\//i.test(loginUrl) ? { siteUrl: new URL(loginUrl).origin } : {}),
        examTitle: exam.title, ...scheduledExamVars(win.startIso, tz, win.buffer), examDuration: exam.exam_duration_minutes ? `${exam.exam_duration_minutes} minutes` : "as mentioned in the exam" };
      const content = renderMail(tpl.body, vars);
      return { email: p.email, name: p.name, examTitle: exam.title, existing: !!ex, subject: fill(tpl.subject, vars).replace(/\s+(?:starts at|at)\s*$/i, "").trim(), html: content.html, text: content.text };
    });
    return { preview: true, window: win, templateName: tpl.name, invalid, items };
  }

  const now = Date.now(); const plan: Record<string, any> = {}; const out: any[] = [];
  const mcqByStudent: Record<string, string> = {};
  let n = 0;
  for (const p of people) {
    const exam = pick(n);
    let studentId = existingByEmail[p.email]?.id as string | undefined; let password = "";
    if (studentId) password = (await readPasswords(db, [studentId]))[studentId] || "";
    else {
      studentId = `s_${now}q${n++}`;
      const { error } = await db.from("students").insert({ id: studentId, name: p.name, email: p.email, is_blocked: false, tab_switch_count: 0, max_tab_switches: alloc.maxTabSwitches, exam_status: "not_started", assigned_questions: [], submissions: [] });
      if (error) { out.push({ email: p.email, name: p.name, ok: false, error: `Could not create student: ${error.message}` }); continue; }
    }
    if (!password) {
      password = genPassword();
      const err = await writePassword(db, studentId, password);
      if (err) { out.push({ email: p.email, name: p.name, ok: false, error: `Could not save password: ${err}` }); continue; }
    }
    plan[studentId] = { examId: exam.id, start: win.startIso, buffer: win.buffer };
    out.push({ email: p.email, name: p.name, ok: true, studentId, password, examId: exam.id, examTitle: exam.title, start: win.startIso, end: win.endIso, windowMinutes: win.buffer, mailed: false });
  }
  if (Object.keys(plan).length) await assignTests(db, plan);

  let mailError = "";
  if (o.sendEmail !== false && Object.keys(plan).length) {
    try {
      const examByStudent: Record<string, string> = {}; const startByStudent: Record<string, string> = {};
      for (const [sid, p] of Object.entries(plan)) { examByStudent[sid] = p.examId; startByStudent[sid] = p.start; }
      const res = await sendCredentialMails({ db, studentIds: Object.keys(plan), loginUrl, target: "login", templateId: tid, examByStudent, startByStudent, tzOffsetMinutes: tz, windowMinutes: win.buffer, source: "quick-allocation" });
      const sent = new Set(res.sentIds); const failed = Object.fromEntries(res.failed.map((f: any) => [f.id, f.error]));
      for (const r of out) if (r.ok) { r.mailed = sent.has(r.studentId); if (!r.mailed) r.mailError = failed[r.studentId] || "Not sent"; }
    } catch (e: any) { mailError = String(e?.message || e); for (const r of out) if (r.ok) r.mailError = mailError; }
  }
  return { preview: false, window: win, invalid, approved: out.filter(r => r.ok).length, results: out, mailError };
}
