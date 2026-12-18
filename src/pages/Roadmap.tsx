import { Hammer } from "lucide-react";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeader from "@/components/PageHeader";
import RoadmapBoard from "@/components/RoadmapBoard";
import { useFeature } from "@/hooks/useFeature";
import { currentFlags } from "@/lib/features";
import { buildRoadmap, STATUS_META, useRoadmap, type RoadmapStatus } from "@/lib/roadmap";

export default function Roadmap() {
  const feat = useFeature("roadmap");
  const s = useRoadmap();
  const shell = (c: React.ReactNode) => <div className="min-h-screen bg-background text-foreground"><Navbar /><main className="container max-w-4xl px-4 py-8">{c}</main><Footer /></div>;
  if (!feat.ready || !s) return null;
  if (!feat.on || !s.page) return shell(<div className="surface p-8 text-center"><h1 className="font-display text-2xl font-bold">Nothing to show yet</h1><p className="mt-2 text-muted-foreground">Check back soon to see what we are building.</p></div>);
  const cards = buildRoadmap(s, currentFlags());
  const groups = (Object.keys(STATUS_META) as RoadmapStatus[]).map((st) => ({ st, items: cards.filter((c) => c.status === st) })).filter((g) => g.items.length);
  return shell(<>
    {feat.preview && <p className="mb-4 rounded-lg bg-amber-500 px-3 py-1.5 text-center text-xs font-semibold text-black">Preview — only admins can see this. Publish it in Admin → Feature releases.</p>}
    <PageHeader icon={Hammer} eyebrow="Roadmap" title={s.heading} description="What we are working on for JobPortalFree, and how far along each thing is." />
    {!groups.length ? <p className="surface p-6 text-sm text-muted-foreground">Nothing listed right now.</p> : (
      <div className="space-y-8">{groups.map((g) => (
        <section key={g.st} aria-label={STATUS_META[g.st].label}>
          <h2 className="mb-1 font-display text-lg font-bold">{STATUS_META[g.st].label} <span className="text-sm font-normal text-muted-foreground">· {STATUS_META[g.st].hint}</span></h2>
          <div className="mt-3"><RoadmapBoard cards={g.items} /></div>
        </section>))}</div>)}
  </>);
}
