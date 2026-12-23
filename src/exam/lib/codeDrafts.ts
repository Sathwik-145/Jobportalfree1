// Saves what a student types in the code editor so nothing is lost when they change question, refresh or run out of time.
export interface CodeDraft { language: string; codeByLang: Record<string, string>; updatedAt: number }
const key = (studentId: string, questionId: string) => `codexam_code_draft_${studentId}_${questionId}`;

export function loadDraft(studentId: string, questionId: string): CodeDraft | null {
  try {
    const d = JSON.parse(localStorage.getItem(key(studentId, questionId)) || 'null');
    return d && typeof d === 'object' && d.codeByLang ? d : null;
  } catch { return null; }
}
export function saveDraft(studentId: string, questionId: string, language: string, code: string) {
  try {
    const prev = loadDraft(studentId, questionId);
    const d: CodeDraft = { language, codeByLang: { ...(prev?.codeByLang || {}), [language]: code }, updatedAt: Date.now() };
    localStorage.setItem(key(studentId, questionId), JSON.stringify(d));
  } catch { /* storage full or blocked: the exam still works, only the safety copy is missing */ }
}
export function clearDrafts(studentId: string, questionIds: string[]) {
  for (const q of questionIds) { try { localStorage.removeItem(key(studentId, q)); } catch {} }
}
/** The code to show when a question opens: the draft, else the last submitted code, else the starter template. */
export function initialCode(draft: CodeDraft | null, lastSub: { language?: string; code?: string } | undefined, language: string, template: string) {
  if (draft?.codeByLang && typeof draft.codeByLang[language] === 'string') return draft.codeByLang[language];
  if (lastSub?.code && (!lastSub.language || lastSub.language === language)) return lastSub.code;
  return template;
}
/** Which language to open: the one last typed in, else the last submission's, else the first allowed. */
export function initialLanguage(draft: CodeDraft | null, lastSub: { language?: string } | undefined, allowed: string[]) {
  const pick = (l?: string) => (l && allowed.includes(l) ? l : '');
  return pick(draft?.language) || pick(lastSub?.language) || allowed[0] || 'python';
}
