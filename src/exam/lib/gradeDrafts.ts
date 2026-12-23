// @ts-nocheck
// At final submit (or when time runs out) grade any code the student wrote but never pressed "Submit Solution" on.
import { loadDraft, clearDrafts } from '@/exam/lib/codeDrafts';
import { gradeCode, isRealCode } from '@/exam/lib/runCode';

/** Returns the submissions to add or replace. Questions with no real code, or code already graded, are skipped. */
export async function gradeCodingDrafts(studentId: string, questions: any[], submissions: any[]) {
  const out: any[] = [];
  for (const q of questions) {
    const draft = loadDraft(studentId, q.id);
    if (!draft) continue;
    const language = draft.language;
    const code = draft.codeByLang?.[language];
    if (!isRealCode(code, language)) continue;
    const existing = (submissions || []).find(s => s.questionId === q.id);
    if (existing && existing.code === code && existing.language === language) continue;
    try { out.push(await gradeCode(q, language, code)); } catch { /* keep going: other questions still get graded */ }
  }
  return out;
}
export { clearDrafts };
