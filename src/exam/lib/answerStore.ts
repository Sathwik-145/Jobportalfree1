// Reads saved answers so the final save never sees an empty list just because the screen had not finished loading.
export function readJson<T>(key: string, fallback: T): T {
  try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v && typeof v === 'object' ? v : fallback; } catch { return fallback; }
}
/** Browser copy first, then whatever is on screen (screen wins when both have an answer). */
export function mergeAnswers<T extends Record<string, any>>(stored: T | null | undefined, onScreen: T | null | undefined): T {
  return { ...(stored || {}), ...(onScreen || {}) } as T;
}
/** A blank text or an empty list of blanks counts as not answered. */
export const hasText = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
export const hasBlanks = (v: unknown) => Array.isArray(v) && v.some(x => typeof x === 'string' && x.trim().length > 0);
