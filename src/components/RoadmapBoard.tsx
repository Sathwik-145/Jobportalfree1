import { Hammer, FlaskConical, CalendarClock, CheckCircle2 } from "lucide-react";
import { STATUS_META, type RoadmapCard, type RoadmapStatus } from "@/lib/roadmap";

const ICON: Record<RoadmapStatus, React.ElementType> = { building: Hammer, testing: FlaskConical, planned: CalendarClock, launched: CheckCircle2 };

/** Cards for roadmap items: status, short description, and a progress bar while something is being built. */
export default function RoadmapBoard({ cards, columns = 2 }: { cards: RoadmapCard[]; columns?: 2 | 3 }) {
  return (
    <ul className={`grid gap-3 sm:grid-cols-2 ${columns === 3 ? "lg:grid-cols-3" : ""}`}>
      {cards.map((c) => {
        const m = STATUS_META[c.status], Icon = ICON[c.status];
        return (
          <li key={c.id} className="surface card-interactive flex flex-col gap-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ${m.tone}`} title={m.hint}><Icon className="h-3.5 w-3.5" /> {m.label}</span>
              {c.eta && <span className="text-[11px] font-medium text-muted-foreground">{c.eta}</span>}
            </div>
            <h3 className="font-display text-base font-bold leading-snug">{c.title}</h3>
            {c.description && <p className="text-sm text-muted-foreground">{c.description}</p>}
            {c.progress !== null && (
              <div className="mt-auto pt-1" role="progressbar" aria-valuenow={c.progress} aria-valuemin={0} aria-valuemax={100} aria-label={`${c.title} progress`}>
                <div className="mb-1 flex justify-between text-[11px] font-semibold text-muted-foreground"><span>Progress</span><span>{c.progress}%</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-muted"><div className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all" style={{ width: `${c.progress}%` }} /></div>
              </div>)}
          </li>);
      })}
    </ul>
  );
}
