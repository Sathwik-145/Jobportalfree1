const KEY = "recent-jobs-v1";
export type RecentJob = { id: string; title: string; company: string };
export const readRecent = (): RecentJob[] => { try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
export function addRecent(j: RecentJob, max = 8) {
  try { localStorage.setItem(KEY, JSON.stringify([j, ...readRecent().filter((x) => x.id !== j.id)].slice(0, max))); } catch { /* storage unavailable */ }
}
export const clearRecent = () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } };
