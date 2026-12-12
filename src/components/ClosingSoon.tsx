import { Link } from "@/lib/router-compat";
import { Hourglass } from "lucide-react";
import { useFeature } from "@/hooks/useFeature";

type J = { id: string; title?: string | null; company?: string | null; deadline?: string | null };
/** A row of jobs whose deadline is within a week, most urgent first. */
export default function ClosingSoon({ jobs }: { jobs: J[] }) {
  const feat = useFeature("closing-soon");
  if (!feat.on) return null;
  const soon = jobs.map((j) => ({ j, d: j.deadline ? Math.ceil((+new Date(j.deadline) - Date.now()) / 864e5) : null }))
    .filter((x): x is { j: J; d: number } => x.d !== null && x.d >= 0 && x.d <= 7).sort((a, b) => a.d - b.d).slice(0, 8);
  if (!soon.length) return null;
  return (
    <section className="mb-6" aria-label="Jobs closing soon">
      <p className="eyebrow mb-2 flex items-center gap-2"><Hourglass className="h-3.5 w-3.5" /> Closing soon {feat.preview && <span className="rounded bg-amber-500 px-1 text-[10px] text-black">Preview</span>}</p>
      <div className="flex gap-2 overflow-x-auto pb-1">{soon.map(({ j, d }) => (
        <Link key={j.id} to={`/jobs/${j.id}`} className="surface card-interactive min-w-[12rem] max-w-[15rem] shrink-0 px-3 py-2">
          <b className="block truncate text-sm">{j.title}</b><span className="block truncate text-xs text-muted-foreground">{j.company}</span>
          <span className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-bold ${d <= 1 ? "bg-red-500/15 text-red-600" : "bg-amber-500/15 text-amber-700"}`}>{d === 0 ? "Closes today" : d === 1 ? "Closes tomorrow" : `${d} days left`}</span></Link>))}</div>
    </section>
  );
}
