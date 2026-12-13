import { useEffect, useRef, useState } from "react";
import { ImagePlus, Search, Loader2 } from "lucide-react";
import { isAllowedGif } from "@/lib/privateChat";

type Gif = { id: string; preview: string; url: string; title: string };
const KEY = ((import.meta as any).env?.VITE_GIPHY_API_KEY || "").toString().trim();
export const gifSearchAvailable = !!KEY;

async function load(q: string): Promise<Gif[]> {
  const base = q ? `https://api.giphy.com/v1/gifs/search?q=${encodeURIComponent(q)}&` : "https://api.giphy.com/v1/gifs/trending?";
  const r = await fetch(`${base}api_key=${encodeURIComponent(KEY)}&limit=24&rating=g`);
  if (!r.ok) throw new Error("gif");
  const j = await r.json();
  return (j.data || []).map((g: any) => ({ id: g.id, title: g.title || "GIF", preview: g.images?.fixed_height_small?.url || g.images?.fixed_height?.url, url: g.images?.fixed_height?.url }))
    .filter((g: Gif) => g.preview && g.url && isAllowedGif(g.url));
}

/** Search GIPHY when VITE_GIPHY_API_KEY is set; otherwise people can still upload a GIF file. */
export default function GifPicker({ onPick, onUpload }: { onPick: (url: string, title: string) => void; onUpload: () => void }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState<Gif[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!KEY) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setBusy(true); setErr("");
      try { setItems(await load(q.trim())); } catch { setErr("Could not load GIFs. Try again."); }
      setBusy(false);
    }, q ? 350 : 0);
    return () => clearTimeout(timer.current);
  }, [q]);
  return (
    <div className="chat-glass w-[21rem] max-w-[90vw] overflow-hidden rounded-2xl shadow-2xl" role="dialog" aria-label="GIF picker">
      {KEY ? (<>
        <div className="relative border-b border-white/10 p-2">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search GIFs…" aria-label="Search GIFs" className="h-9 w-full rounded-xl border border-white/10 bg-white/5 pl-9 pr-3 text-sm outline-none focus:border-violet-400/60" />
        </div>
        <div className="grid max-h-64 grid-cols-2 gap-1.5 overflow-y-auto p-2">
          {busy && <p className="col-span-2 flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>}
          {err && <p className="col-span-2 py-6 text-center text-sm text-red-300">{err}</p>}
          {!busy && !err && !items.length && <p className="col-span-2 py-6 text-center text-sm text-muted-foreground">No GIFs found.</p>}
          {!busy && items.map((g) => (
            <button key={g.id} type="button" onClick={() => onPick(g.url, g.title)} className="overflow-hidden rounded-xl bg-white/5 transition hover:ring-2 hover:ring-violet-400" aria-label={`Send GIF: ${g.title}`}>
              <img src={g.preview} alt={g.title} loading="lazy" className="h-24 w-full object-cover" />
            </button>))}
        </div>
        <p className="border-t border-white/10 px-3 py-1.5 text-[10px] text-muted-foreground">Powered by GIPHY</p>
      </>) : (
        <div className="space-y-3 p-4 text-sm">
          <p className="font-semibold">Send a GIF</p>
          <p className="text-xs text-muted-foreground">GIF search is not switched on for this site yet. You can still send a GIF file from your device.</p>
        </div>)}
      <div className="border-t border-white/10 p-2"><button type="button" onClick={onUpload} className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/8 py-2 text-sm font-semibold transition hover:bg-white/15"><ImagePlus className="h-4 w-4" /> Upload a GIF from your device</button></div>
    </div>
  );
}
