import { useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { History, X } from "lucide-react";
import { clearRecent, readRecent, type RecentJob } from "@/lib/recentJobs";
import { useFeature } from "@/hooks/useFeature";

export default function RecentlyViewed() {
  const feat = useFeature("recently-viewed");
  const [list, setList] = useState<RecentJob[]>([]);
  useEffect(() => { setList(readRecent()); }, []);
  if (!feat.on || !list.length) return null;
  return (
    <section className="mb-6" aria-label="Recently viewed jobs">
      <div className="mb-2 flex items-center justify-between"><p className="eyebrow flex items-center gap-2"><History className="h-3.5 w-3.5" /> Recently viewed {feat.preview && <span className="rounded bg-amber-500 px-1 text-[10px] text-black">Preview</span>}</p>
        <button type="button" onClick={() => { clearRecent(); setList([]); }} className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><X className="h-3 w-3" /> Clear</button></div>
      <div className="flex gap-2 overflow-x-auto pb-1">{list.map((j) => (
        <Link key={j.id} to={`/jobs/${j.id}`} className="surface card-interactive min-w-[11rem] max-w-[14rem] shrink-0 px-3 py-2"><b className="block truncate text-sm">{j.title}</b><span className="block truncate text-xs text-muted-foreground">{j.company}</span></Link>))}</div>
    </section>
  );
}
