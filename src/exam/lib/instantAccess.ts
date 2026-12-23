import type { PersonalSlot } from './examAvailability';
export function grantInstantAccess(slots: Record<string, Record<string, PersonalSlot>>, studentIds: string[], examId: string, minutes: number, now: string) {
  if (!examId || !studentIds.length || !Number.isInteger(minutes) || minutes < 5 || minutes > 1440 || !Number.isFinite(Date.parse(now))) throw new Error('Select students and a test, and enter 5–1440 minutes.');
  const next = { ...slots };
  for (const id of studentIds) next[id] = { ...(next[id] || {}), [examId]: { start: now, buffer: minutes } };
  return next;
}
/** Instant starts begin a couple of minutes in the past so a student whose clock is a little behind is not told "starts soon". */
export const INSTANT_SKEW_MIN = 2;
export const instantStart = (now = Date.now()) => new Date(now - INSTANT_SKEW_MIN * 60000).toISOString();
export const instantBuffer = (minutes: number) => Math.min(1440, Math.max(5, Math.round(minutes)) + INSTANT_SKEW_MIN);
