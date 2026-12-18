import { useEffect, useState } from "react";
import { supabase } from "@/lib/db-client";
import { FEATURES, isPublished, type FlagState } from "@/lib/features";

export type RoadmapStatus = "building" | "testing" | "planned" | "launched";
export type RoadmapItem = { id: string; title: string; description: string; status: RoadmapStatus; progress: number; eta: string; hidden?: boolean };
export type RoadmapSettings = {
  landing: boolean;        // show the "We're building this" section on the landing page
  page: boolean;           // show the full /roadmap page
  autoTesting: boolean;    // list built-but-unpublished features as "Testing"
  showLaunched: boolean;   // keep launched items visible
  landingCount: number;    // how many cards the landing page shows
  heading: string;
  items: RoadmapItem[];
};
export const STATUS_META: Record<RoadmapStatus, { label: string; rank: number; tone: string; hint: string }> = {
  building: { label: "Building", rank: 0, tone: "bg-amber-500/15 text-amber-700 dark:text-amber-300", hint: "We are working on it now" },
  testing: { label: "Testing", rank: 1, tone: "bg-sky-500/15 text-sky-700 dark:text-sky-300", hint: "Built, being checked before launch" },
  planned: { label: "Planned", rank: 2, tone: "bg-violet-500/15 text-violet-700 dark:text-violet-300", hint: "On the list, not started yet" },
  launched: { label: "Launched", rank: 3, tone: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300", hint: "Live for everyone" },
};
export const DEFAULT_ROADMAP: RoadmapSettings = {
  landing: true, page: true, autoTesting: true, showLaunched: false, landingCount: 4, heading: "We're building this",
  items: [
    { id: "saved-search-alerts", title: "Email alerts for saved searches", description: "Get an email when a new job matches a search you saved.", status: "planned", progress: 0, eta: "" },
    { id: "admin-analytics", title: "Admin analytics charts", description: "Charts of visits, sign-ups and applications for the site owner.", status: "planned", progress: 0, eta: "" },
  ],
};

export const clampProgress = (n: unknown) => { const v = Math.round(Number(n)); return Number.isFinite(v) ? Math.min(100, Math.max(0, v)) : 0; };
const STATUSES = Object.keys(STATUS_META) as RoadmapStatus[];
/** Cleans whatever is stored so the page can trust it. */
export function sanitizeRoadmap(raw: unknown): RoadmapSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<RoadmapSettings>;
  const items = (Array.isArray(r.items) ? r.items : DEFAULT_ROADMAP.items).slice(0, 30).map((x, i): RoadmapItem => ({
    id: String((x as RoadmapItem)?.id || `item-${i}`).slice(0, 60),
    title: String((x as RoadmapItem)?.title || "").trim().slice(0, 80),
    description: String((x as RoadmapItem)?.description || "").trim().slice(0, 240),
    status: STATUSES.includes((x as RoadmapItem)?.status) ? (x as RoadmapItem).status : "planned",
    progress: clampProgress((x as RoadmapItem)?.progress),
    eta: String((x as RoadmapItem)?.eta || "").trim().slice(0, 30),
    hidden: !!(x as RoadmapItem)?.hidden,
  })).filter((x) => x.title);
  const count = Math.round(Number(r.landingCount));
  return {
    landing: r.landing ?? DEFAULT_ROADMAP.landing, page: r.page ?? DEFAULT_ROADMAP.page, autoTesting: r.autoTesting ?? DEFAULT_ROADMAP.autoTesting,
    showLaunched: r.showLaunched ?? DEFAULT_ROADMAP.showLaunched, landingCount: Number.isFinite(count) ? Math.min(12, Math.max(1, count)) : DEFAULT_ROADMAP.landingCount,
    heading: String(r.heading || DEFAULT_ROADMAP.heading).trim().slice(0, 60) || DEFAULT_ROADMAP.heading, items,
  };
}

export type RoadmapCard = { id: string; title: string; description: string; status: RoadmapStatus; progress: number | null; eta: string; auto: boolean };
const firstSentence = (t: string) => { const m = t.match(/^(.+?[.!?])(\s|$)/); return (m ? m[1] : t).slice(0, 200); };
/** What visitors see: your own items plus (optionally) features that are built but not published yet, in order. */
export function buildRoadmap(s: RoadmapSettings, flags: FlagState | null): RoadmapCard[] {
  const manual: RoadmapCard[] = s.items.filter((i) => !i.hidden && (s.showLaunched || i.status !== "launched"))
    .map((i) => ({ id: i.id, title: i.title, description: i.description, status: i.status, progress: i.status === "building" ? i.progress : null, eta: i.eta, auto: false }));
  const taken = new Set(manual.map((m) => m.title.toLowerCase()));
  const auto: RoadmapCard[] = s.autoTesting
    ? FEATURES.filter((f) => f.isNew && f.id !== "roadmap" && !isPublished(f.id, flags) && !taken.has(f.name.toLowerCase()))
        .map((f) => ({ id: `auto-${f.id}`, title: f.name, description: firstSentence(f.description), status: "testing" as const, progress: null, eta: "", auto: true }))
    : [];
  return [...manual, ...auto].map((c, i) => ({ c, i })).sort((a, b) => STATUS_META[a.c.status].rank - STATUS_META[b.c.status].rank || a.i - b.i).map((x) => x.c);
}

const KEY = "roadmap";
const EVT = "jpf:roadmap-changed";
export async function loadRoadmap(): Promise<RoadmapSettings> {
  try { const { data } = await supabase.from("site_settings").select("value").eq("key", KEY).maybeSingle(); return sanitizeRoadmap(data?.value); }
  catch { return DEFAULT_ROADMAP; }
}
export async function saveRoadmap(v: RoadmapSettings): Promise<RoadmapSettings> {
  const clean = sanitizeRoadmap(v);
  const { error } = await supabase.from("site_settings").upsert({ key: KEY, value: clean as never, updated_at: new Date().toISOString() });
  if (error) throw error;
  window.dispatchEvent(new CustomEvent(EVT));
  return clean;
}
export function useRoadmap() {
  const [s, setS] = useState<RoadmapSettings | null>(null);
  useEffect(() => {
    let live = true; const run = () => loadRoadmap().then((v) => live && setS(v));
    run(); window.addEventListener(EVT, run);
    return () => { live = false; window.removeEventListener(EVT, run); };
  }, []);
  return s;
}
