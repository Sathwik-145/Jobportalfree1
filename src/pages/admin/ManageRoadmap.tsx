import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Hammer, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import PageHeader from "@/components/PageHeader";
import RoadmapBoard from "@/components/RoadmapBoard";
import { UnsavedChangesPrompt } from "@/components/UnsavedChanges";
import { useDirty } from "@/hooks/useDirty";
import { useFeature } from "@/hooks/useFeature";
import { currentFlags } from "@/lib/features";
import { Link } from "@/lib/router-compat";
import { buildRoadmap, clampProgress, loadRoadmap, saveRoadmap, STATUS_META, type RoadmapItem, type RoadmapSettings, type RoadmapStatus } from "@/lib/roadmap";

const newItem = (): RoadmapItem => ({ id: `item-${Date.now().toString(36)}`, title: "", description: "", status: "planned", progress: 0, eta: "" });
const Row = ({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) => (
  <li className="flex items-center justify-between gap-4 py-3"><div className="min-w-0"><p className="text-sm font-medium">{label}</p><p className="text-xs text-muted-foreground">{hint}</p></div><Switch checked={checked} onCheckedChange={onChange} aria-label={label} /></li>
);

/** Admin → Roadmap: the "We're building this" section and page. Everything visitors see is previewed at the bottom. */
export default function ManageRoadmap() {
  const feat = useFeature("roadmap");
  const [s, setS] = useState<RoadmapSettings | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => { loadRoadmap().then(setS); }, []);
  const d = useDirty(s);
  const set = (patch: Partial<RoadmapSettings>) => setS((x) => (x ? { ...x, ...patch } : x));
  const setItem = (i: number, patch: Partial<RoadmapItem>) => setS((x) => (x ? { ...x, items: x.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) } : x));
  const move = (i: number, dir: -1 | 1) => setS((x) => { if (!x) return x; const a = [...x.items], j = i + dir; if (j < 0 || j >= a.length) return x; [a[i], a[j]] = [a[j], a[i]]; return { ...x, items: a }; });
  const save = async (): Promise<boolean> => {
    if (!s) return false;
    if (s.items.some((i) => !i.title.trim())) { toast.error("Every item needs a title."); return false; }
    const snap = d.snapshot(); setSaving(true);
    try { const clean = await saveRoadmap(s); setS(clean); d.markSaved(JSON.stringify(clean)); toast.success("Roadmap saved"); setSaving(false); return true; }
    catch (e: any) { toast.error(e?.message || "Could not save"); setSaving(false); void snap; return false; }
  };
  const cards = useMemo(() => (s ? buildRoadmap(s, currentFlags()) : []), [s, feat.ready]);
  if (!s) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>;
  return (
    <div className="space-y-5" {...d.bind}>
      <UnsavedChangesPrompt dirty={d.dirty} onSave={save} />
      <PageHeader icon={Hammer} eyebrow="Admin" title="Roadmap — “We’re building this”" description="Show visitors what is coming. It appears as a section on the landing page and as a full page at /roadmap."
        actions={<Button className="gap-2" onClick={save} disabled={saving || !d.dirty}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Save changes</Button>} />
      <p className={`rounded-lg p-3 text-sm ${feat.live ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/10 text-amber-800 dark:text-amber-300"}`}>
        {feat.live ? "The roadmap is published, so visitors can see what is switched on below." : <>The roadmap is <b>not published</b> yet, so only you see it (as a preview). <Link to="/admin/features" className="underline">Publish it in Feature releases</Link> when you are happy.</>}
        {d.dirty && " · Unsaved changes"}
      </p>

      <section className="surface p-4">
        <h3 className="mb-1 font-semibold">Where it shows</h3>
        <ul className="divide-y">
          <Row label="Landing page section" hint="The “We’re building this” cards on the home page." checked={s.landing} onChange={(v) => set({ landing: v })} />
          <Row label="Full roadmap page" hint="The /roadmap page with every item, grouped by status." checked={s.page} onChange={(v) => set({ page: v })} />
          <Row label="Include features that are built but not published" hint="Listed automatically as “Testing” from Feature releases, and removed when you publish them." checked={s.autoTesting} onChange={(v) => set({ autoTesting: v })} />
          <Row label="Keep launched items visible" hint="Otherwise items marked Launched are hidden." checked={s.showLaunched} onChange={(v) => set({ showLaunched: v })} />
        </ul>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <div><label htmlFor="rm-h" className="mb-1 block text-xs font-semibold text-muted-foreground">Heading</label><Input id="rm-h" value={s.heading} maxLength={60} onChange={(e) => set({ heading: e.target.value })} /></div>
          <div><label htmlFor="rm-c" className="mb-1 block text-xs font-semibold text-muted-foreground">Cards on the landing page</label>
            <select id="rm-c" value={s.landingCount} onChange={(e) => set({ landingCount: Number(e.target.value) })} className="h-10 w-full rounded-md border bg-background px-3 text-sm">{[2, 3, 4, 6, 8, 12].map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
        </div>
      </section>

      <section className="surface p-4">
        <div className="mb-3 flex items-center justify-between"><h3 className="font-semibold">Your items</h3><Button size="sm" variant="outline" className="gap-1.5" onClick={() => set({ items: [...s.items, newItem()] })} disabled={s.items.length >= 30}><Plus className="h-4 w-4" /> Add item</Button></div>
        {!s.items.length && <p className="text-sm text-muted-foreground">No items yet. Features that are built but not published can still appear automatically.</p>}
        <ul className="space-y-3">{s.items.map((it, i) => (
          <li key={it.id} className="rounded-xl border p-3">
            <div className="grid gap-2 sm:grid-cols-[1fr_9rem]">
              <Input value={it.title} maxLength={80} placeholder="Title, e.g. Email alerts for saved searches" aria-label="Title" onChange={(e) => setItem(i, { title: e.target.value })} />
              <select value={it.status} aria-label="Status" onChange={(e) => setItem(i, { status: e.target.value as RoadmapStatus })} className="h-10 rounded-md border bg-background px-3 text-sm">{(Object.keys(STATUS_META) as RoadmapStatus[]).map((k) => <option key={k} value={k}>{STATUS_META[k].label}</option>)}</select>
            </div>
            <Textarea className="mt-2" rows={2} maxLength={240} value={it.description} placeholder="One or two short sentences about what it does for visitors" aria-label="Description" onChange={(e) => setItem(i, { description: e.target.value })} />
            <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
              {it.status === "building" && <label className="flex items-center gap-2">Progress <Input type="number" min={0} max={100} value={it.progress} onChange={(e) => setItem(i, { progress: clampProgress(e.target.value) })} className="h-9 w-20" aria-label="Progress percent" />%</label>}
              <label className="flex items-center gap-2">Expected <Input value={it.eta} maxLength={30} placeholder="e.g. January" onChange={(e) => setItem(i, { eta: e.target.value })} className="h-9 w-36" aria-label="Expected date" /></label>
              <label className="flex items-center gap-2"><Switch checked={!it.hidden} onCheckedChange={(v) => setItem(i, { hidden: !v })} aria-label="Show this item" /> Visible</label>
              <span className="ml-auto flex items-center gap-1">
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp className="h-4 w-4" /></Button>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8" aria-label="Move down" disabled={i === s.items.length - 1} onClick={() => move(i, 1)}><ArrowDown className="h-4 w-4" /></Button>
                <Button type="button" size="icon" variant="ghost" className="h-8 w-8 text-destructive" aria-label="Delete item" onClick={() => { if (window.confirm(`Delete “${it.title || "this item"}”?`)) set({ items: s.items.filter((_, j) => j !== i) }); }}><Trash2 className="h-4 w-4" /></Button>
              </span>
            </div>
          </li>))}</ul>
        <p className="mt-3 text-xs text-muted-foreground">Progress only shows while an item is “Building”. Order within a status follows this list.</p>
      </section>

      <section className="surface p-4">
        <h3 className="mb-1 font-semibold">Full preview</h3>
        <p className="mb-3 text-xs text-muted-foreground">This is everything the full roadmap page shows, in the order visitors see it. The landing page shows the first {s.landingCount}.</p>
        {cards.length ? <RoadmapBoard cards={cards} /> : <p className="text-sm text-muted-foreground">Nothing is visible right now.</p>}
      </section>
    </div>
  );
}
