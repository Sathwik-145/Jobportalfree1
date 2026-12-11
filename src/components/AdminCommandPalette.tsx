import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@/lib/router-compat";
import { Search, CornerDownLeft } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useFeature } from "@/hooks/useFeature";

export type PaletteItem = { label: string; to: string; group: string };

/** Ctrl+K / ⌘K: type a few letters and jump to any admin page. */
export default function AdminCommandPalette({ items }: { items: PaletteItem[] }) {
  const feat = useFeature("admin-command-palette");
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState(0);
  useEffect(() => {
    if (!feat.on) return;
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen((o) => !o); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [feat.on]);
  useEffect(() => { if (open) { setQ(""); setSel(0); } }, [open]);
  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (t ? items.filter((i) => `${i.label} ${i.group}`.toLowerCase().includes(t)) : items).slice(0, 12);
  }, [items, q]);
  if (!feat.on) return null;
  const go = (i?: PaletteItem) => { if (!i) return; setOpen(false); navigate(i.to); };
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-md gap-0 overflow-hidden rounded-2xl p-0">
        <DialogTitle className="sr-only">Jump to an admin page</DialogTitle>
        <label className="flex items-center gap-2 border-b px-4 py-3"><Search className="h-4 w-4 text-muted-foreground" />
          <input autoFocus value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} placeholder="Jump to… (e.g. mail, festivals)" aria-label="Search admin pages"
            onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setSel((s) => Math.min(s + 1, results.length - 1)); } else if (e.key === "ArrowUp") { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); } else if (e.key === "Enter") go(results[sel]); }}
            className="w-full bg-transparent text-sm outline-none" /></label>
        <ul role="listbox" className="max-h-80 overflow-y-auto p-1.5">
          {results.map((r, i) => (
            <li key={r.to} role="option" aria-selected={i === sel}><button type="button" onMouseEnter={() => setSel(i)} onClick={() => go(r)} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm ${i === sel ? "bg-primary/10" : ""}`}>
              <span><b>{r.label}</b><span className="ml-2 text-xs text-muted-foreground">{r.group}</span></span>{i === sel && <CornerDownLeft className="h-3.5 w-3.5 text-muted-foreground" />}</button></li>))}
          {!results.length && <li className="px-3 py-6 text-center text-sm text-muted-foreground">No page matches “{q}”.</li>}
        </ul>
        <p className="border-t px-4 py-2 text-[11px] text-muted-foreground">↑ ↓ to move · Enter to open · Esc to close {feat.preview && "· Preview (admins only)"}</p>
      </DialogContent>
    </Dialog>
  );
}
