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
