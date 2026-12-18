import { ArrowRight, Hammer } from "lucide-react";
import { Link } from "@/lib/router-compat";
import RoadmapBoard from "@/components/RoadmapBoard";
import { useFeature } from "@/hooks/useFeature";
import { currentFlags } from "@/lib/features";
import { buildRoadmap, useRoadmap } from "@/lib/roadmap";

/** Landing-page section: what is being built. Hidden when the feature is not published (admins see a preview) or the admin switched it off. */
export default function RoadmapSection() {
  const feat = useFeature("roadmap");
  const s = useRoadmap();
  if (!feat.ready || !feat.on || !s || !s.landing) return null;
  const cards = buildRoadmap(s, currentFlags());
  if (!cards.length) return null;
  const shown = cards.slice(0, s.landingCount);
  return (
    <section className="container px-4 py-10 md:py-14" aria-labelledby="roadmap-heading">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow mb-1 flex items-center gap-2"><Hammer className="h-3.5 w-3.5" /> On the way {feat.preview && <span className="rounded bg-amber-500 px-1.5 text-[10px] font-bold text-black">Preview</span>}</p>
          <h2 id="roadmap-heading" className="font-display text-2xl font-extrabold tracking-tight md:text-3xl">{s.heading}</h2>
          <p className="mt-1 text-sm text-muted-foreground">New things we are working on for JobPortalFree.</p>
        </div>
        {s.page && <Link to="/roadmap" className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline">See everything <ArrowRight className="h-4 w-4" /></Link>}
      </div>
      <RoadmapBoard cards={shown} columns={shown.length >= 3 ? 3 : 2} />
    </section>
  );
}
