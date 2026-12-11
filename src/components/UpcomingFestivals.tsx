import { Link } from "@/lib/router-compat";
import { PartyPopper, CalendarDays } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useFestival, upcomingFestivals, daysLabel } from "@/lib/festivals";
import { useFeature } from "@/hooks/useFeature";
import { useAuth } from "@/contexts/AuthContext";

const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString(undefined, { day: "numeric", month: "short" });

/** Small "Diwali in 5 days" chip for the top bar. Opens a list of the next festivals. */
export function UpcomingFestivalsChip({ className = "" }: { className?: string }) {
  const feat = useFeature("festival-countdown");
  const { settings } = useFestival();
  const { isAdmin } = useAuth();
  if (!feat.on || !settings.enabled) return null;
  const list = upcomingFestivals(settings, new Date(), 5);
  if (!list.length) return null;
  const next = list[0];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" aria-label="Upcoming festivals" className={`inline-flex items-center gap-1.5 rounded-full border bg-background/70 px-3 py-1.5 text-xs font-semibold hover:bg-muted ${className}`}>
          <span aria-hidden>{next.festival.emoji}</span>
          <span className="max-w-[11rem] truncate">{next.festival.name} {daysLabel(next.days)}</span>
          {feat.preview && <span className="rounded bg-amber-500 px-1 text-[10px] text-black">Preview</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 rounded-2xl p-3">
        <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-muted-foreground"><CalendarDays className="h-3.5 w-3.5" /> Upcoming festivals</p>
        <ul className="space-y-1">{list.map((u) => (
          <li key={u.festival.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5 hover:bg-muted">
            <span className="text-xl" aria-hidden>{u.festival.emoji}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold">{u.festival.name}</span><span className="block text-xs text-muted-foreground">{fmt(u.date)}</span></span>
            <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{u.days === 0 ? "Today" : u.days === 1 ? "Tomorrow" : `${u.days} days`}</span>
          </li>))}</ul>
        {isAdmin && <div className="mt-2 flex gap-3 border-t pt-2 text-xs"><Link to="/admin/festivals" className="font-semibold text-primary">Festival settings</Link><Link to="/admin/festival-mails" className="font-semibold text-primary">Festival mails</Link></div>}
      </PopoverContent>
    </Popover>
  );
}

/** Admin overview card: the next festivals with days left and quick links. */
export function UpcomingFestivalsCard() {
  const { settings } = useFestival();
  const feat = useFeature("festival-countdown");
  if (!feat.on) return null;
  const list = upcomingFestivals(settings, new Date(), 4);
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
