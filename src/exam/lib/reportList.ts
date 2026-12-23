// @ts-nocheck
// Helpers for the admin Reports list: ordering, and provisional results for students who started but have not submitted.
import { fibIsCorrect } from '@/exam/lib/fibGrading';

export type SortMode = 'newest' | 'oldest' | 'name' | 'high' | 'low';
export const SORT_LABELS: Record<SortMode, string> = { newest: 'Newest first', oldest: 'Oldest first', name: 'Name A–Z', high: 'Highest score', low: 'Lowest score' };

/** Orders report rows. `when` and `score` read a row's last activity (ISO text) and its percentage. */
export function sortReports<T>(rows: T[], mode: SortMode, when: (r: T) => string | undefined, score: (r: T) => number, name: (r: T) => string): T[] {
  const t = (r: T) => Date.parse(when(r) || '') || 0;
  const out = [...rows];
  switch (mode) {
    case 'oldest': return out.sort((a, b) => t(a) - t(b) || name(a).localeCompare(name(b)));
    case 'name': return out.sort((a, b) => name(a).localeCompare(name(b)) || t(b) - t(a));
    case 'high': return out.sort((a, b) => score(b) - score(a) || t(b) - t(a));
    case 'low': return out.sort((a, b) => score(a) - score(b) || t(b) - t(a));
    default: return out.sort((a, b) => t(b) - t(a) || name(a).localeCompare(name(b)));
  }
}

/**
 * Turns the live snapshot a student's browser sent into report rows, so a test that was started but not yet submitted
 * still shows what has been answered so far. Coding is not graded here (it is graded at final submit).
 */
export function provisionalFromLive(live: any, exam: any, mcqs: any[], writings: any[], fibs: any[]) {
  const at = live?.lastSeen || new Date().toISOString();
  const answers = live?.answers || {};
  const mcqIds = new Set(exam?.mcqIds || []), wIds = new Set(exam?.writingIds || []), fIds = new Set(exam?.fibIds || []);
  const mcqSubs = Object.entries(answers.mcq || {}).filter(([id]) => mcqIds.has(id)).map(([id, idx]) => {
    const m = mcqs.find(x => x.id === id); const ok = !!m && idx === m.correctIndex;
    return { studentId: live.studentId, examId: live.examId, mcqId: id, selectedIndex: idx, isCorrect: ok, marksAwarded: ok ? (m.marks ?? 1) : 0, submittedAt: at };
  });
  const writingSubs = Object.entries(answers.writing || {}).filter(([id, t]) => wIds.has(id) && String(t).trim()).map(([id, t]) => {
    const w = writings.find(x => x.id === id); const wc = String(t).trim().split(/\s+/).length;
    return { studentId: live.studentId, examId: live.examId, writingId: id, answerText: t, wordCount: wc, marksAwarded: 0, maxMarks: w?.marks ?? 0, submittedAt: at };
  });
  const fibSubs = Object.entries(answers.fib || {}).filter(([id, a]) => fIds.has(id) && Array.isArray(a) && a.some(x => String(x).trim())).map(([id, a]) => {
    const f = fibs.find(x => x.id === id); const ok = !!f && fibIsCorrect(f, a);
    return { studentId: live.studentId, examId: live.examId, fibId: id, answers: a, isCorrect: ok, marksAwarded: ok ? (f.marks ?? 1) : 0, maxMarks: f?.marks ?? 1, submittedAt: at };
  });
  return { mcqSubs, writingSubs, fibSubs };
}

/** "Live" within 90 seconds of the last signal, "Idle" within 15 minutes, otherwise "Disconnected". */
export function liveState(lastSeenIso: string | undefined, finished: boolean | undefined, now = Date.now()): 'live' | 'idle' | 'offline' | 'done' {
  if (finished) return 'done';
  const age = now - (Date.parse(lastSeenIso || '') || 0);
  return age < 90000 ? 'live' : age < 15 * 60000 ? 'idle' : 'offline';
}
