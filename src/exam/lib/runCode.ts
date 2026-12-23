// @ts-nocheck
// Runs a student's code against test cases through the browser-reachable runner and turns it into a graded submission.
import { LANGUAGE_TEMPLATES } from '@/exam/data/sampleData';

/** True when the editor holds something the student actually wrote (not blank, not the starter template). */
export function isRealCode(code: string | undefined | null, language: string): boolean {
  const c = String(code ?? '').trim();
  if (!c) return false;
  return c !== String(LANGUAGE_TEMPLATES[language] || '').trim();
}

export async function runTestCases(testCases: any[], code: string, language: string) {
  if (!isRealCode(code, language)) {
    return testCases.map(tc => ({ passed: false, input: tc.input, expected: tc.expectedOutput, got: '(no output)', error: 'No solution code written. Please write your solution before running tests.' }));
  }
  try {
    const response = await fetch('/api/public/execute-code', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, language, testCases }) });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !Array.isArray(data.results)) throw new Error(data.error || `Runner HTTP ${response.status}`);
    return data.results.map(r => ({ ...r, got: r.got || '(no output)' }));
  } catch (e: any) {
    const message = e?.message || 'Unable to reach code runner';
    return testCases.map(tc => ({ passed: false, input: tc.input, expected: tc.expectedOutput, got: '(no output)', error: message }));
  }
}

/** Marks are proportional to the test cases passed (public and hidden together). */
export function marksFor(passed: number, total: number, maxMarks: number): number {
  return total > 0 ? Math.round((passed / total) * maxMarks) : 0;
}

/** Runs every public and hidden test case and returns the submission to store. */
export async function gradeCode(question: any, language: string, code: string) {
  const [pub, priv] = await Promise.all([runTestCases(question.publicTestCases || [], code, language), runTestCases(question.privateTestCases || [], code, language)]);
  const passedPub = pub.filter(r => r.passed).length, passedPriv = priv.filter(r => r.passed).length;
  const maxMarks = question.maxMarks || 10;
  return {
    questionId: question.id, language, code,
    passedPublic: passedPub, totalPublic: pub.length, passedPrivate: passedPriv, totalPrivate: priv.length,
    submittedAt: new Date().toISOString(), publicResults: pub, privateResults: priv,
    marks: marksFor(passedPub + passedPriv, pub.length + priv.length, maxMarks), maxMarks,
  };
}
