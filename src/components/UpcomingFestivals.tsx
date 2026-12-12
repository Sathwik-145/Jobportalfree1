import { Link } from "@/lib/router-compat";
import { PartyPopper } from "lucide-react";
import { useFestival, upcomingFestivals, type FestivalSettings } from "@/lib/festivals";
import { useFeature } from "@/hooks/useFeature";

const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** Admin overview card: the next festivals with days left and quick links. */
export function UpcomingFestivalsCard() {
  const { settings } = useFestival();
  const feat = useFeature("festival-countdown");
  if (!feat.on) return null;
  return <UpcomingFestivalsList settings={settings} limit={4} />;
}

/** The next festivals with days left. Used in the Festivals tab and on the admin Overview. */
export function UpcomingFestivalsList({ settings, limit = 6 }: { settings: FestivalSettings; limit?: number }) {
  const list = upcomingFestivals(settings, new Date(), limit);
  return (
    <div className="surface p-5">
      <div className="mb-3 flex items-center justify-between"><h3 className="flex items-center gap-2 text-sm font-semibold md:text-base"><PartyPopper className="h-4 w-4 text-primary" /> Upcoming festivals</h3><Link to="/admin/festivals" className="link-grow text-xs font-medium text-primary">Manage</Link></div>
      {list.length === 0 ? <p className="text-sm text-muted-foreground">No festivals are switched on.</p> : (
        <ul className="space-y-2">{list.map((u) => (
          <li key={u.festival.id} className="flex items-center gap-3 text-sm"><span className="text-xl" aria-hidden>{u.festival.emoji}</span>
            <span className="min-w-0 flex-1"><b className="block truncate">{u.festival.name}</b><span className="text-xs text-muted-foreground">{fmt(u.date)}</span></span>
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{u.days === 0 ? "Today" : u.days === 1 ? "Tomorrow" : `in ${u.days} days`}</span></li>))}</ul>)}
      <Link to="/admin/festival-mails" className="mt-3 inline-block text-xs font-semibold text-primary">Plan a festival mail →</Link>
    </div>
  );
}
