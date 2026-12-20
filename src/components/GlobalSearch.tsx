import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useLocation } from "@/lib/router-compat";
import { Search, CornerDownLeft, Briefcase } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useAuth } from "@/contexts/AuthContext";
import { useFeature } from "@/hooks/useFeature";
import { supabase } from "@/lib/db-client";
import { filterEntries, isSearchBlocked, safeTerm, visibleEntries, type SearchEntry } from "@/lib/searchIndex";

export const OPEN_SEARCH_EVENT = "jpf:open-search";
export const openGlobalSearch = () => window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
type Row = SearchEntry & { icon?: "job" };

/** Ctrl+K / ⌘K on every page: find any page (admins also get the admin and CodeXam pages) and open jobs by name. */
export default function GlobalSearch() {
  const feat = useFeature("global-search");
  const { isAdmin, isSubadmin, subadminPerms } = useAuth() as any;
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  const [jobs, setJobs] = useState<Row[]>([]);
  const blocked = isSearchBlocked(pathname);
  const allowed = feat.on && !blocked;

  useEffect(() => {
    if (!allowed) { setOpen(false); return; }
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    const onOpen = () => setOpen(true);
    window.addEventListener("keydown", onKey); window.addEventListener(OPEN_SEARCH_EVENT, onOpen);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener(OPEN_SEARCH_EVENT, onOpen); };
  }, [allowed]);
  useEffect(() => { if (open) { setQ(""); setSel(0); setJobs([]); } }, [open]);

  const entries = useMemo(() => visibleEntries({ isAdmin: !!isAdmin, isSubadmin: !!isSubadmin, perms: (subadminPerms as any) || null }), [isAdmin, isSubadmin, subadminPerms]);
  const pages = useMemo(() => filterEntries(entries, q), [entries, q]);

  const seq = useRef(0);
  useEffect(() => {
    const term = safeTerm(q);
    if (!open || term.length < 2) { setJobs([]); return; }
    const my = ++seq.current;
    const t = setTimeout(async () => {
      try {
        const { data } = await (supabase as any).from("jobs").select("id,title,company").ilike("title", `%${term}%`).limit(5);
        if (my === seq.current) setJobs((data || []).map((j: any) => ({ label: j.title, to: `/jobs/${j.id}`, group: j.company || "Job", icon: "job" as const })));
      } catch { if (my === seq.current) setJobs([]); }
    }, 220);
    return () => clearTimeout(t);
  }, [q, open]);

  const results: Row[] = [...pages, ...jobs];
  if (!allowed) return null;
  const go = (r?: Row) => { if (!r) return; setOpen(false); navigate(r.to); };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-lg gap-0 overflow-hidden rounded-2xl p-0">
        <DialogTitle className="sr-only">Search the site</DialogTitle>
        <label className="flex items-center gap-2 border-b px-4 py-3"><Search className="h-4 w-4 text-muted-foreground" />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} aria-label="Search the site"
            placeholder={isAdmin ? "Search pages, admin, exam settings, jobs…" : "Search pages and jobs…"}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); }
              else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
              else if (e.key === "Enter") { e.preventDefault(); go(results[sel]); }
            }}
            className="w-full bg-transparent text-sm outline-none" /></label>
        <ul role="listbox" className="max-h-80 overflow-y-auto p-1.5">
          {results.map((r, i) => (
            <li key={`${r.to}-${i}`} role="option" aria-selected={i === sel}>
              <button type="button" onMouseEnter={() => setSel(i)} onClick={() => go(r)}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm ${i === sel ? "bg-primary/10" : ""}`}>
                <span className="flex min-w-0 items-center gap-2">{r.icon === "job" && <Briefcase className="h-3.5 w-3.5 shrink-0 text-primary" />}<b className="truncate">{r.label}</b><span className="truncate text-xs text-muted-foreground">{r.group}</span></span>
                {i === sel && <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />}
              </button>
            </li>
          ))}
          {!results.length && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing matches “{q}”.</li>}
        </ul>
        <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">↑ ↓ to move · Enter to open · Esc to close {feat.preview && "· Preview (admins only)"}</p>
      </DialogContent>
    </Dialog>
  );
}
