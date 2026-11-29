/** Saved job searches kept in the browser (no account needed). */
export interface SavedSearch { id: string; name: string; q: string; type: string; level: string }

const KEY = "saved-job-searches-v1";
const MAX = 8;

export function searchLabel(s: { q: string; type: string; level: string }): string {
  const parts = [s.q.trim(), s.type !== "all" ? s.type : "", s.level !== "all" ? s.level : ""].filter(Boolean);
  return parts.join(" · ") || "All jobs";
}

/** Adds a search at the top; an identical one moves to the top instead of duplicating. */
export function addSearch(list: SavedSearch[], s: Omit<SavedSearch, "id" | "name">): SavedSearch[] {
  const same = (a: SavedSearch) => a.q.trim().toLowerCase() === s.q.trim().toLowerCase() && a.type === s.type && a.level === s.level;
  const existing = list.find(same);
  const entry: SavedSearch = existing ?? { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: searchLabel(s), q: s.q.trim(), type: s.type, level: s.level };
  return [entry, ...list.filter((x) => x !== existing)].slice(0, MAX);
}

export const removeSearch = (list: SavedSearch[], id: string) => list.filter((s) => s.id !== id);

export function loadSearches(): SavedSearch[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "[]");
    return Array.isArray(raw)
      ? raw.filter((s) => s && typeof s.id === "string" && typeof s.q === "string").map((s) => ({ id: s.id, name: String(s.name || ""), q: s.q, type: String(s.type || "all"), level: String(s.level || "all") })).slice(0, MAX)
      : [];
  } catch { return []; }
}

export function storeSearches(list: SavedSearch[]) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage unavailable */ }
}
