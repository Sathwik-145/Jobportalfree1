import { supabase } from "@/lib/db-client";

/**
 * Releasable features. New work ships switched OFF (published: false) so the admin can test it first
 * (admins always see unpublished features, marked "Preview") and then publish. Turning a feature off
 * again shows the previous page/behaviour (`whenOff`).
 */
export type FeatureDef = { id: string; name: string; description: string; defaultPublished: boolean; isNew: boolean; whenOff: string; where: string; testPath?: string };

export const FEATURES: FeatureDef[] = [
  { id: "mock-interviews", name: "Mock interviews", isNew: true, defaultPublished: false, where: "/mock-interviews",
    description: "AI practice interviews: pick a role and level, answer by typing or speaking, and get a score and feedback for every answer.",
    whenOff: "Visitors see the “Coming soon” page.", testPath: "/mock-interviews" },
  { id: "job-interview-kit", name: "Practise for this job", isNew: true, defaultPublished: false, where: "Job detail page",
    description: "A button on each job that opens a mock interview already set to that job's role.",
    whenOff: "The button is hidden.", testPath: "/jobs" },
  { id: "private-chat", name: "Private chat", isNew: true, defaultPublished: false, where: "/chats (create), /c/chat-name (the chat link), Admin → Private Chats (overview)",
    description: "Create a chat with a unique name and a password, and send the link. People create their own login, then see only that chat — not the rest of the website. Chats support emoji, GIFs, photos, PDFs, pasted images, replies, reactions and a live admin view (Admin → Private Chats → Live). Needs the database script database/upgrade-private-chat.sql to be run once; run it again after updates.",
    whenOff: "Creating chats and opening chat links stops working; existing chats are kept and work again when you publish.", testPath: "/chats" },
  { id: "shortcuts", name: "Keyboard shortcuts", isNew: true, defaultPublished: false, where: "Every page · cheat sheet with “?” · Admin → Keyboard shortcuts",
    description: "Quick keys with animated hints: ? opens the cheat sheet, / jumps to search, T switches light and dark, G then a letter opens a page, and admins get A then a letter for admin pages.",
    whenOff: "Shortcuts do nothing and no hints appear.", testPath: "/" },
  { id: "roadmap", name: "“We’re building this” roadmap", isNew: true, defaultPublished: false, where: "Landing page section and /roadmap; edit in Admin → Roadmap",
    description: "Shows visitors what you are building: a section on the landing page and a full page. You choose the items, status and progress, and can switch either one off.",
    whenOff: "The landing page section and the /roadmap page are hidden.", testPath: "/roadmap" },
  { id: "resume-check", name: "Resume keyword check", isNew: true, defaultPublished: false, where: "/resume-check",
    description: "Paste a resume and a job description to see a match score and the important keywords the resume is missing.",
    whenOff: "The page shows “not available yet” and the menu link is hidden.", testPath: "/resume-check" },
  { id: "daily-practice", name: "Daily practice & streak", isNew: true, defaultPublished: false, where: "/daily-practice",
    description: "Five quick aptitude, tech, English and career questions every day, with a streak counter to keep people coming back.",
    whenOff: "The page shows “not available yet” and the menu link is hidden.", testPath: "/daily-practice" },
  { id: "closing-soon", name: "Closing soon row", isNew: true, defaultPublished: false, where: "Jobs page",
    description: "A row of jobs whose deadline is within 7 days, most urgent first.", whenOff: "The row is hidden.", testPath: "/jobs" },
  { id: "job-notes", name: "Private job notes", isNew: true, defaultPublished: false, where: "Job detail page",
    description: "A notes box on every job. Notes are saved only on the visitor's own device.", whenOff: "The notes box is hidden (notes already written are kept on the device).", testPath: "/jobs" },
  { id: "festival-countdown", name: "Festival countdown", isNew: true, defaultPublished: false, where: "Header headline bar, Festivals tab, admin Overview",
    description: "A headline such as “🎄 Christmas in 5 days” appears in the top headline bar automatically a few days before each festival (you choose how many, and can switch it off in Admin → Festivals). The Festivals tab and the admin Overview also list the next festivals.",
    whenOff: "No countdown headline and no upcoming list (festival themes and greetings are not affected).", testPath: "/" },
  { id: "profile-strength", name: "Profile strength meter", isNew: true, defaultPublished: false, where: "Profile page",
    description: "A completeness score with the next steps to improve a profile.", whenOff: "The meter is hidden.", testPath: "/profile" },
  { id: "recently-viewed", name: "Recently viewed jobs", isNew: true, defaultPublished: false, where: "Jobs page",
    description: "A row of the last jobs the visitor opened, so they can get back quickly.", whenOff: "The row is hidden.", testPath: "/jobs" },
  { id: "global-search", name: "Search everywhere (Ctrl+K)", isNew: true, defaultPublished: false, where: "Every page · top bar",
    description: "Press Ctrl+K (⌘K on Mac) or tap the Search button on any page, including the landing page, to jump to pages and jobs. Admins also find admin and CodeXam pages, e.g. typing “exam settings”.", whenOff: "The shortcut and the Search button are hidden.", testPath: "/" },
  { id: "landing-new-designs", name: "New home designs (Nova, Bento)", isNew: true, defaultPublished: false, where: "Home page",
    description: "Two new home page looks you can pick in Admin → Landing page (or Edit on the home page). The old designs stay as they are.", whenOff: "If one of these is chosen, visitors still see the Classic design. Admins see the new one marked as preview.", testPath: "/" },
  { id: "exam-admin-tabs", name: "CodeXam grouped tabs", isNew: true, defaultPublished: true, where: "CodeXam admin",
    description: "Pages that belong together (question types, sign-ups, monitoring, results) get a tab strip at the top so you can switch without the sidebar.", whenOff: "Only the sidebar is shown, as before.", testPath: "/exam-admin" },
  { id: "resume-builder", name: "Resume builder", isNew: false, defaultPublished: true, where: "/resume-builder",
    description: "Build a resume and download it as a PDF.", whenOff: "The page shows a short “not available” note and the menu link is hidden.", testPath: "/resume-builder" },
  { id: "job-match", name: "Smart job matching", isNew: false, defaultPublished: true, where: "Job cards & job pages",
    description: "The match percentage ring on jobs, based on the visitor's skills.", whenOff: "Job cards show without a match score.", testPath: "/jobs" },
  { id: "job-compare", name: "Compare jobs", isNew: false, defaultPublished: true, where: "Jobs list",
    description: "Select jobs and compare them side by side.", whenOff: "The compare button is hidden.", testPath: "/jobs" },
];

export type FlagState = Record<string, { published: boolean; at?: string }>;
export const FLAGS_KEY = "feature_flags";

let cache: FlagState | null = null;
let inflight: Promise<FlagState> | null = null;
const listeners = new Set<() => void>();

export function isPublished(id: string, flags: FlagState | null): boolean {
  const f = flags?.[id];
  if (f) return f.published === true;
  return FEATURES.find((x) => x.id === id)?.defaultPublished ?? false;
}
export async function loadFlags(force = false): Promise<FlagState> {
  if (cache && !force) return cache;
  if (!inflight || force) {
    inflight = (async () => {
      try {
        const { data } = await supabase.from("site_settings").select("value").eq("key", FLAGS_KEY).maybeSingle();
        cache = (data?.value && typeof data.value === "object" ? data.value : {}) as FlagState;
      } catch { cache = cache || {}; }
      inflight = null; listeners.forEach((l) => l());
      return cache!;
    })();
  }
  return inflight;
}
export async function setFeaturePublished(id: string, published: boolean) {
  const next: FlagState = { ...(cache || (await loadFlags(true))), [id]: { published, at: new Date().toISOString() } };
  const { error } = await supabase.from("site_settings").upsert({ key: FLAGS_KEY, value: next as any, updated_at: new Date().toISOString() });
  if (error) throw error;
  cache = next; listeners.forEach((l) => l());
}
export function subscribeFlags(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
export function currentFlags() { return cache; }
