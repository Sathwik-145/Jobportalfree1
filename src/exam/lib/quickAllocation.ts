// Shared by browser and server (no imports): rules for "Quick test allocation".
export const DEFAULT_BUFFER_MINUTES = 30;

const EMAIL = /^[^\s@,;<>()"]+@[^\s@,;<>()"]+\.[^\s@,;<>()"]{2,}$/;
export interface QuickPerson { email: string; name: string }

/** "Priya <priya@x.com>, ravi@y.com; sam@z.com" → unique valid people. Invalid pieces are returned separately. */
export function parsePeople(text: string, max = 100): { people: QuickPerson[]; invalid: string[] } {
  const seen = new Set<string>(); const people: QuickPerson[] = []; const invalid: string[] = [];
  for (const raw of String(text || '').split(/[\n,;]+/)) {
    const piece = raw.trim(); if (!piece) continue;
    const m = /^(.*?)<\s*([^<>]+)\s*>$/.exec(piece);
    const email = (m ? m[2] : piece).trim().toLowerCase();
    if (!EMAIL.test(email)) { invalid.push(piece); continue; }
    if (seen.has(email)) continue; seen.add(email);
    people.push({ email, name: (m ? m[1].replace(/["']/g, '').trim() : '') || nameFromEmail(email) });
  }
  return { people: people.slice(0, max), invalid };
}

export function nameFromEmail(email: string): string {
  const local = String(email).split('@')[0].replace(/[._\-+0-9]+/g, ' ').trim();
  return local ? local.replace(/\b\w/g, c => c.toUpperCase()) : 'Student';
}

/** Start blank → now. Buffer blank/invalid → 30 minutes. The test can be started from `start` until `end`. */
export function resolveWindow(opts: { startIso?: string | null; bufferMinutes?: unknown; now?: number }) {
  const now = opts.now ?? Date.now();
  const parsed = opts.startIso ? Date.parse(opts.startIso) : NaN;
  const start = Number.isFinite(parsed) ? parsed : now;
  const n = Math.round(Number(opts.bufferMinutes));
  const buffer = Number.isFinite(n) && n >= 5 ? Math.min(10080, n) : DEFAULT_BUFFER_MINUTES;
  return { startIso: new Date(start).toISOString(), buffer, endIso: new Date(start + buffer * 60000).toISOString(), startsNow: start <= now + 60000 };
}

type ExamLike = { id: string; status: string; question_ids?: unknown; mcq_ids?: unknown; writing_ids?: unknown; fib_ids?: unknown; questionIds?: unknown; mcqIds?: unknown; writingIds?: unknown; fibIds?: unknown };
const n = (v: unknown) => (Array.isArray(v) ? v.length : 0);
const parts = (e: ExamLike) => ({ code: n(e.question_ids ?? e.questionIds), mcq: n(e.mcq_ids ?? e.mcqIds), writing: n(e.writing_ids ?? e.writingIds), fib: n(e.fib_ids ?? e.fibIds) });
/** True when the test has multiple-choice questions and nothing else. */
export const isMcqOnly = (e: ExamLike) => { const p = parts(e); return p.mcq > 0 && p.code + p.writing + p.fib === 0; };
/** Published (active/scheduled) MCQ-only tests. */
export const mcqOnlyExams = <T extends ExamLike>(exams: T[]) => exams.filter(e => (e.status === 'active' || e.status === 'scheduled') && isMcqOnly(e));
export function pickRandomMcqExam<T extends ExamLike>(exams: T[], rand: () => number = Math.random): T | null {
  const list = mcqOnlyExams(exams);
  return list.length ? list[Math.min(list.length - 1, Math.floor(rand() * list.length))] : null;
}
/** A test students can actually be given: not a draft and not empty. */
export const allocatable = (e: ExamLike) => e.status !== 'draft' && (() => { const p = parts(e); return p.code + p.mcq + p.writing + p.fib > 0; })();

/**
 * One-click weekly plan: every student gets a random MCQ-only test for each upcoming day.
 * Tests the student already submitted are skipped, and a test is not repeated until all others were used.
 * Past days in `existing` are kept as they are.
 */
export function randomMcqPlan(opts: {
  studentIds: string[]; days: string[]; today: string; exams: ExamLike[]; completed?: Record<string, Set<string>>;
  existing?: Record<string, Record<string, string | string[]>>; rand?: () => number;
}) {
  const rand = opts.rand || Math.random;
  const plan: Record<string, Record<string, string | string[]>> = { ...(opts.existing || {}) };
  const noTest: string[] = []; let assignedDays = 0;
  for (const sid of opts.studentIds) {
    const pool = opts.exams.filter(e => e.status !== 'draft' && isMcqOnly(e) && !opts.completed?.[sid]?.has(e.id)).map(e => e.id);
    const days: Record<string, string | string[]> = {};
    for (const [d, v] of Object.entries(plan[sid] || {})) if (d < opts.today) days[d] = v;
    if (!pool.length) { noTest.push(sid); plan[sid] = days; continue; }
    let deck: string[] = [];
    for (const d of opts.days.filter(d => d >= opts.today)) {
      if (!deck.length) { deck = [...pool]; for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; } }
      days[d] = [deck.pop() as string]; assignedDays++;
    }
    plan[sid] = days;
  }
  return { plan, noTest, assignedDays };
}
