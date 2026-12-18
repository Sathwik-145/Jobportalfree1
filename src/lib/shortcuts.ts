import { useEffect, useState } from "react";
import { supabase } from "@/lib/db-client";

export type ShortcutGroup = "basics" | "goto" | "admin";
export type ShortcutAction = "help" | "search" | "theme" | "top";
export type Shortcut = {
  id: string;
  keys: string[];            // one key, or a sequence such as ["g", "j"]
  label: string;             // short name
  use: string;               // what it is for (shown in the admin page)
  group: ShortcutGroup;
  to?: string;               // navigates here
  action?: ShortcutAction;   // or does this
  adminOnly?: boolean;
};
export const GROUP_META: Record<ShortcutGroup, { title: string; hint: string }> = {
  basics: { title: "Basics", hint: "Work on any page" },
  goto: { title: "Go to a page", hint: "Press G, then a letter" },
  admin: { title: "Admin", hint: "Press A, then a letter (admins only)" },
};

export const SHORTCUTS: Shortcut[] = [
  { id: "help", keys: ["?"], label: "Show all shortcuts", use: "Opens the shortcut cheat sheet so people can learn the rest.", group: "basics", action: "help" },
  { id: "search", keys: ["/"], label: "Jump to search", use: "Puts the cursor in the page's search box, like on the Jobs page.", group: "basics", action: "search" },
  { id: "theme", keys: ["t"], label: "Switch light / dark", use: "Flips between light and dark mode without reaching for the menu.", group: "basics", action: "theme" },
  { id: "top", keys: ["u"], label: "Scroll to top", use: "Smoothly scrolls back to the top of a long page.", group: "basics", action: "top" },
  { id: "go-home", keys: ["g", "h"], label: "Home", use: "Back to the landing page.", group: "goto", to: "/" },
  { id: "go-jobs", keys: ["g", "j"], label: "Browse jobs", use: "Opens the jobs list.", group: "goto", to: "/jobs" },
  { id: "go-saved", keys: ["g", "s"], label: "Saved jobs", use: "Opens your shortlist.", group: "goto", to: "/saved-jobs" },
  { id: "go-apps", keys: ["g", "a"], label: "My applications", use: "Tracks every job you applied to.", group: "goto", to: "/my-applications" },
  { id: "go-prep", keys: ["g", "p"], label: "Interview prep", use: "Questions and tips for interviews.", group: "goto", to: "/interview-prep" },
  { id: "go-resume", keys: ["g", "r"], label: "Resume builder", use: "Builds a resume PDF.", group: "goto", to: "/resume-builder" },
  { id: "go-practice", keys: ["g", "d"], label: "Daily practice", use: "Today's five questions and your streak.", group: "goto", to: "/daily-practice" },
  { id: "go-chat", keys: ["g", "m"], label: "Private chat", use: "Your private chat channels.", group: "goto", to: "/c" },
  { id: "go-contact", keys: ["g", "c"], label: "Contact us", use: "Opens the contact page.", group: "goto", to: "/contact" },
  { id: "ad-home", keys: ["a", "d"], label: "Admin dashboard", use: "Opens the admin overview.", group: "admin", to: "/admin", adminOnly: true },
  { id: "ad-features", keys: ["a", "f"], label: "Feature releases", use: "Publish or unpublish new features.", group: "admin", to: "/admin/features", adminOnly: true },
  { id: "ad-roadmap", keys: ["a", "r"], label: "Roadmap", use: "Edit the “We’re building this” section.", group: "admin", to: "/admin/roadmap", adminOnly: true },
  { id: "ad-chats", keys: ["a", "c"], label: "Private chats", use: "Watch chats live and change chat controls.", group: "admin", to: "/admin/chats", adminOnly: true },
  { id: "ad-jobs", keys: ["a", "j"], label: "Manage jobs", use: "Edit or remove job posts.", group: "admin", to: "/admin/manage-jobs", adminOnly: true },
  { id: "ad-users", keys: ["a", "u"], label: "Users", use: "See and manage people who signed up.", group: "admin", to: "/admin/users", adminOnly: true },
  { id: "ad-mail", keys: ["a", "m"], label: "Mail", use: "Send and design emails.", group: "admin", to: "/admin/mail", adminOnly: true },
  { id: "ad-exam", keys: ["a", "e"], label: "CodeXam admin", use: "Opens the exam portal admin.", group: "admin", to: "/exam-admin", adminOnly: true },
  { id: "ad-keys", keys: ["a", "k"], label: "Keyboard shortcuts (this page)", use: "Opens the shortcuts page you are reading.", group: "admin", to: "/admin/shortcuts", adminOnly: true },
];
export const PREFIXES = ["g", "a"];

/** Pages where plain keys must never act: exams, the chat room, anywhere people type answers. */
export const BLOCKED_PREFIXES = ["/exam-student", "/exam-take", "/exam-instructions", "/exam-permissions", "/exam-apply", "/exam-register", "/start", "/c/", "/login", "/forgot-password"];
export const isBlockedPath = (path: string) => BLOCKED_PREFIXES.some((p) => path === p.replace(/\/$/, "") && p !== "/c/" || path.startsWith(p));

/** True when the key press is going into a text box, so it must not trigger a shortcut. */
export function isTypingTarget(el: EventTarget | null): boolean {
  const e = el as HTMLElement | null;
  if (!e || !e.tagName) return false;
  const tag = e.tagName.toLowerCase();
  return tag === "input" || tag === "textarea" || tag === "select" || e.isContentEditable === true || e.getAttribute?.("role") === "textbox";
}

export type ShortcutOptions = { enabled: boolean; hints: boolean; groups: Record<ShortcutGroup, boolean>; off: string[] };
export const DEFAULT_SHORTCUT_OPTIONS: ShortcutOptions = { enabled: true, hints: true, groups: { basics: true, goto: true, admin: true }, off: [] };
export function sanitizeShortcutOptions(raw: unknown): ShortcutOptions {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<ShortcutOptions>;
  const g = (r.groups && typeof r.groups === "object" ? r.groups : {}) as Partial<Record<ShortcutGroup, boolean>>;
  const ids = new Set(SHORTCUTS.map((s) => s.id));
  return {
    enabled: r.enabled ?? true, hints: r.hints ?? true,
    groups: { basics: g.basics ?? true, goto: g.goto ?? true, admin: g.admin ?? true },
    off: Array.isArray(r.off) ? r.off.filter((x): x is string => typeof x === "string" && ids.has(x)) : [],
  };
}
/** Shortcuts that are currently usable for this person. */
export function activeShortcuts(opts: ShortcutOptions, isAdmin: boolean): Shortcut[] {
  if (!opts.enabled) return [];
  return SHORTCUTS.filter((s) => (!s.adminOnly || isAdmin) && opts.groups[s.group] && !opts.off.includes(s.id));
}
export type MatchResult = { exact: Shortcut | null; partial: Shortcut[] };
/** Looks at the keys pressed so far: a finished shortcut, or the ones that could still follow. */
export function matchKeys(buffer: string[], list: Shortcut[]): MatchResult {
  const exact = list.find((s) => s.keys.length === buffer.length && s.keys.every((k, i) => k === buffer[i])) || null;
  const partial = list.filter((s) => s.keys.length > buffer.length && buffer.every((k, i) => s.keys[i] === k));
  return { exact, partial };
}
export const isPrefixKey = (k: string, list: Shortcut[]) => list.some((s) => s.keys.length > 1 && s.keys[0] === k);
/** How to show a key on a keycap. */
export const keyLabel = (k: string) => ({ "?": "?", "/": "/", esc: "Esc", mod: "Ctrl" } as Record<string, string>)[k] || k.toUpperCase();

const KEY = "shortcut_options";
const EVT = "jpf:shortcuts-changed";
export async function loadShortcutOptions(): Promise<ShortcutOptions> {
  try { const { data } = await supabase.from("site_settings").select("value").eq("key", KEY).maybeSingle(); return sanitizeShortcutOptions(data?.value); }
  catch { return DEFAULT_SHORTCUT_OPTIONS; }
}
export async function saveShortcutOptions(v: ShortcutOptions): Promise<ShortcutOptions> {
  const clean = sanitizeShortcutOptions(v);
  const { error } = await supabase.from("site_settings").upsert({ key: KEY, value: clean as never, updated_at: new Date().toISOString() });
  if (error) throw error;
  window.dispatchEvent(new CustomEvent(EVT));
  return clean;
}
export function useShortcutOptions(): ShortcutOptions {
  const [o, setO] = useState<ShortcutOptions>(DEFAULT_SHORTCUT_OPTIONS);
  useEffect(() => {
    let live = true; const run = () => loadShortcutOptions().then((v) => live && setO(v));
    run(); window.addEventListener(EVT, run);
    return () => { live = false; window.removeEventListener(EVT, run); };
  }, []);
  return o;
}
