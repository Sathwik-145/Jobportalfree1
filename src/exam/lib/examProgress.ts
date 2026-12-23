// @ts-nocheck
// Collects everything a student has typed so far (answers + code drafts) and sends it to the server every so often,
// so the admin can watch live and no work is lost even if the browser dies.
import { readJson } from '@/exam/lib/answerStore';
import { loadDraft } from '@/exam/lib/codeDrafts';

export function collectProgress(studentId: string, exam: any, extra: { section?: string; tabSwitches?: number; finished?: boolean; startedAt?: string } = {}) {
  const mcq = readJson<Record<string, number>>(`codexam_mcq_answers_${studentId}_${exam.id}`, {});
  const writing = readJson<Record<string, string>>(`codexam_writing_${studentId}_${exam.id}`, {});
  const fib = readJson<Record<string, string[]>>(`codexam_fib_${studentId}_${exam.id}`, {});
  const code: Record<string, { language: string; code: string }> = {};
  for (const qid of (Array.isArray(exam.questionIds) ? exam.questionIds : [])) {
    const d = loadDraft(studentId, qid);
    if (d && typeof d.codeByLang?.[d.language] === 'string') code[qid] = { language: d.language, code: d.codeByLang[d.language].slice(0, 20000) };
  }
  const writingTrim = Object.fromEntries(Object.entries(writing).map(([k, v]) => [k, String(v).slice(0, 8000)]));
  return { studentId, examId: exam.id, ...extra, answers: { mcq, writing: writingTrim, fib }, code };
}

let lastSent = 0;
export async function sendProgress(payload: any, force = false) {
  if (!payload) return;
  const now = Date.now();
  if (!force && now - lastSent < 8000) return;
  lastSent = now;
  try { await fetch('/api/public/exam-heartbeat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload), keepalive: JSON.stringify(payload).length < 60000 }); } catch { /* the exam keeps working offline */ }
}
/** Sends immediately, then every `everyMs` and whenever the tab is hidden. Returns a stop function. */
export function startHeartbeat(getPayload: () => any, everyMs = 30000) {
  const go = (force = false) => { try { void sendProgress(getPayload(), force); } catch {} };
  go(true);
  const t = setInterval(() => go(), everyMs);
  const onHide = () => { if (document.hidden) go(true); };
  document.addEventListener('visibilitychange', onHide);
  return () => { clearInterval(t); document.removeEventListener('visibilitychange', onHide); };
}
