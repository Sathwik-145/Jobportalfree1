import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Keyboard, Search, X } from "lucide-react";
import Keycaps from "@/components/Keycaps";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/components/ThemeProvider";
import { useFeature } from "@/hooks/useFeature";
import { useLocation, useNavigate } from "@/lib/router-compat";
import { GROUP_META, activeShortcuts, isBlockedPath, isPrefixKey, isTypingTarget, matchKeys, useShortcutOptions, type Shortcut, type ShortcutGroup } from "@/lib/shortcuts";

const SEQ_TIMEOUT = 1400;

/** One listener for the whole site: runs shortcuts, shows the key hint chip and the animated cheat sheet. */
export default function KeyboardShortcuts() {
  const feat = useFeature("shortcuts");
  const { isAdmin } = useAuth();
  const opts = useShortcutOptions();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { resolvedTheme, setTheme } = useTheme();
  const [helpOpen, setHelpOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [buffer, setBuffer] = useState<string[]>([]);
  const [flash, setFlash] = useState<{ label: string; keys: string[] } | null>(null);
  const [lastKey, setLastKey] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const list = useMemo(() => activeShortcuts(opts, isAdmin), [opts, isAdmin]);
  const blocked = isBlockedPath(pathname);
  const on = feat.ready && feat.on && !blocked;

  const run = useCallback((s: Shortcut) => {
    setFlash({ label: s.label, keys: s.keys }); clearTimeout(flashTimer.current); flashTimer.current = setTimeout(() => setFlash(null), 1100);
    if (s.to) navigate(s.to);
    else if (s.action === "help") setHelpOpen(true);
    else if (s.action === "theme") setTheme(resolvedTheme === "dark" ? "light" : "dark");
    else if (s.action === "top") window.scrollTo({ top: 0, behavior: "smooth" });
    else if (s.action === "search") {
      const el = document.querySelector<HTMLElement>("[data-shortcut-search], input[type=search], input[placeholder*='earch' i], input[aria-label*='earch' i]");
      if (el) { el.focus(); (el as HTMLInputElement).select?.(); el.scrollIntoView({ block: "center", behavior: "smooth" }); }
      else setFlash({ label: "No search box on this page", keys: ["/"] });
    }
  }, [navigate, setTheme, resolvedTheme]);

  useEffect(() => {
    if (!on) return;
    const reset = () => { setBuffer([]); clearTimeout(timer.current); };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.key === "Escape") { if (helpOpen) setHelpOpen(false); reset(); return; } // works even while the search box in the cheat sheet has focus
      if (isTypingTarget(e.target)) { if (buffer.length) reset(); return; }
      if (e.key.length !== 1) return;
      if (!helpOpen && document.querySelector('[role="dialog"], [role="alertdialog"]')) return; // another popup is open
      const k = e.key === "?" || e.key === "/" ? e.key : e.key.toLowerCase();
      setLastKey(k + ":" + Date.now());
      const next = [...buffer, k];
      let m = matchKeys(next, list);
      if (!m.exact && !m.partial.length && buffer.length) { next.splice(0, next.length, k); m = matchKeys(next, list); } // wrong 2nd key: start over with this one
      if (m.exact) { e.preventDefault(); reset(); run(m.exact); return; }
      if (m.partial.length && isPrefixKey(next[0], list)) { e.preventDefault(); setBuffer(next); clearTimeout(timer.current); timer.current = setTimeout(reset, SEQ_TIMEOUT); return; }
      reset();
    };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); clearTimeout(timer.current); };
  }, [on, buffer, list, run, helpOpen]);
  useEffect(() => () => clearTimeout(flashTimer.current), []);
  useEffect(() => { if (!helpOpen) setFilter(""); }, [helpOpen]);

  const follow = buffer.length ? matchKeys(buffer, list).partial : [];
  const groups = (Object.keys(GROUP_META) as ShortcutGroup[]).map((g) => ({
    g, items: list.filter((s) => s.group === g && (!filter.trim() || `${s.label} ${s.use}`.toLowerCase().includes(filter.trim().toLowerCase()))),
  })).filter((x) => x.items.length);
  if (!on || !opts.enabled) return null;
  let row = 0;
  return (<>
    <AnimatePresence>
      {opts.hints && buffer.length > 0 && (
        <motion.div key="hint" initial={{ opacity: 0, y: 24, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 16, scale: 0.96 }} transition={{ type: "spring", stiffness: 420, damping: 30 }}
          className="fixed bottom-5 left-1/2 z-[250] w-[min(92vw,34rem)] -translate-x-1/2 rounded-2xl border bg-card/95 p-3 shadow-2xl backdrop-blur" role="status" aria-live="polite">
          <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground"><Keycaps keys={buffer} active={buffer.length} /> <span>then press…</span></div>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">{follow.map((s, i) => (
            <motion.li key={s.id} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.025 }} className="flex items-center gap-2 text-sm"><kbd className="keycap">{s.keys[s.keys.length - 1].toUpperCase()}</kbd><span className="truncate">{s.label}</span></motion.li>))}</ul>
        </motion.div>)}
      {opts.hints && flash && buffer.length === 0 && (
        <motion.div key="flash" initial={{ opacity: 0, y: 20, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }} transition={{ type: "spring", stiffness: 500, damping: 28 }}
          className="fixed bottom-5 left-1/2 z-[250] flex -translate-x-1/2 items-center gap-3 rounded-full border bg-card/95 px-4 py-2 text-sm font-semibold shadow-xl backdrop-blur" role="status">
          <Keycaps keys={flash.keys} active={flash.keys.length} /> {flash.label}</motion.div>)}
    </AnimatePresence>

    <AnimatePresence>
      {helpOpen && (
        <motion.div key="help" className="fixed inset-0 z-[300] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setHelpOpen(false)} role="dialog" aria-modal="true" aria-label="Keyboard shortcuts">
          <motion.div initial={{ opacity: 0, scale: 0.92, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.96, y: 12 }} transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border bg-card text-card-foreground shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 border-b p-4">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-primary/10 text-primary"><Keyboard className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1"><h2 className="font-display text-lg font-bold">Keyboard shortcuts</h2><p className="text-xs text-muted-foreground">Press <kbd className="keycap" style={{ height: "1.25rem", minWidth: "1.25rem" }}>?</kbd> any time. They work when you are not typing in a box.{feat.preview ? " (Preview — only admins see this until it is published.)" : ""}</p></div>
              <button type="button" onClick={() => setHelpOpen(false)} aria-label="Close" className="rounded-full p-2 hover:bg-muted"><X className="h-4 w-4" /></button>
            </div>
            <div className="relative border-b px-4 py-2"><Search className="pointer-events-none absolute left-7 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input autoFocus value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Find a shortcut…" aria-label="Find a shortcut" className="h-9 w-full rounded-lg bg-muted pl-9 pr-3 text-sm outline-none" /></div>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4">
              {!groups.length && <p className="py-8 text-center text-sm text-muted-foreground">No shortcut matches “{filter}”.</p>}
              {groups.map(({ g, items }) => (
                <section key={g}><h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-muted-foreground">{GROUP_META[g].title} <span className="font-normal normal-case tracking-normal">· {GROUP_META[g].hint}</span></h3>
                  <ul className="grid gap-1.5 sm:grid-cols-2">{items.map((s) => (
                    <motion.li key={s.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(row++ * 0.018, 0.4) }} className="flex items-center justify-between gap-3 rounded-xl px-3 py-2 hover:bg-muted/60">
                      <span className="min-w-0 truncate text-sm">{s.label}</span><Keycaps keys={s.keys} active={lastKey.startsWith(s.keys[0] + ":") && s.keys.length === 1 ? 1 : 0} /></motion.li>))}</ul></section>))}
            </div>
          </motion.div>
        </motion.div>)}
    </AnimatePresence>
  </>);
}
