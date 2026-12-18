import { useEffect, useState } from "react";
import { Keyboard, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";
import PageHeader from "@/components/PageHeader";
import Keycaps from "@/components/Keycaps";
import { Switch } from "@/components/ui/switch";
import { useFeature } from "@/hooks/useFeature";
import { Link } from "@/lib/router-compat";
import { GROUP_META, SHORTCUTS, isTypingTarget, keyLabel, loadShortcutOptions, saveShortcutOptions, type ShortcutGroup, type ShortcutOptions } from "@/lib/shortcuts";

/** Admin → Keyboard shortcuts: every shortcut, what it is for, and switches to control them. */
export default function AdminShortcuts() {
  const feat = useFeature("shortcuts");
  const [opts, setOpts] = useState<ShortcutOptions | null>(null);
  const [pressed, setPressed] = useState("");
  useEffect(() => { loadShortcutOptions().then(setOpts); }, []);
  // Practice pad: shows the key you press, animated.
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (isTypingTarget(e.target) || e.ctrlKey || e.metaKey || e.altKey) return; setPressed(e.key.length === 1 ? e.key.toLowerCase() : e.key); };
    window.addEventListener("keydown", on); return () => window.removeEventListener("keydown", on);
  }, []);
  const change = async (next: ShortcutOptions) => {
    const before = opts; setOpts(next);
    try { setOpts(await saveShortcutOptions(next)); toast.success("Saved"); } catch (e: any) { setOpts(before); toast.error(e?.message || "Could not save"); }
  };
  if (!opts) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>;
  const off = new Set(opts.off);
  return (
    <div className="space-y-5">
      <PageHeader icon={Keyboard} eyebrow="Admin" title="Keyboard shortcuts" description="Every shortcut on the site, what it is for, and switches to turn any of them off. Changes save the moment you flip a switch." />
      <p className={`rounded-lg p-3 text-sm ${feat.live ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-amber-500/10 text-amber-800 dark:text-amber-300"}`}>
        {feat.live ? "Shortcuts are published, so visitors can use them." : <>Shortcuts are <b>not published</b> yet. Only you can use them (try pressing <b>?</b> on any page). <Link to="/admin/features" className="underline">Publish them in Feature releases</Link> when you are ready.</>}
      </p>

      <section className="surface p-4">
        <h3 className="mb-2 font-semibold">Controls</h3>
        <ul className="divide-y">
          <li className="flex items-center justify-between gap-4 py-3"><div><p className="text-sm font-medium">Keyboard shortcuts on</p><p className="text-xs text-muted-foreground">Master switch. Off means no shortcut works anywhere.</p></div><Switch checked={opts.enabled} onCheckedChange={(v) => change({ ...opts, enabled: v })} aria-label="Shortcuts on" /></li>
          <li className="flex items-center justify-between gap-4 py-3"><div><p className="text-sm font-medium">Show animated key hints</p><p className="text-xs text-muted-foreground">The small chip that appears after pressing G or A, listing what can come next, and the “Opening…” confirmation.</p></div><Switch checked={opts.hints} onCheckedChange={(v) => change({ ...opts, hints: v })} aria-label="Key hints" /></li>
          {(Object.keys(GROUP_META) as ShortcutGroup[]).map((g) => (
            <li key={g} className="flex items-center justify-between gap-4 py-3"><div><p className="text-sm font-medium">{GROUP_META[g].title} group</p><p className="text-xs text-muted-foreground">{GROUP_META[g].hint}</p></div><Switch checked={opts.groups[g]} onCheckedChange={(v) => change({ ...opts, groups: { ...opts.groups, [g]: v } })} aria-label={`${GROUP_META[g].title} shortcuts`} /></li>))}
        </ul>
        <p className="mt-3 text-xs text-muted-foreground">Shortcuts never act while someone is typing in a box, and they are switched off on exam pages, the chat room and sign-in pages. The existing <b>Ctrl/⌘ + K</b> admin search keeps working.</p>
      </section>

      <section className="surface relative overflow-hidden p-5">
        <div className="mb-3 flex items-center gap-2"><Sparkles className="h-4 w-4 text-primary" /><h3 className="font-semibold">Try the keys</h3></div>
        <p className="mb-3 text-sm text-muted-foreground">Press any key on your keyboard (not in a text box) and watch it light up. The shortcut chips below pulse when you press their key.</p>
        <div className="flex min-h-14 items-center justify-center rounded-2xl bg-muted/50 p-4">
          {pressed ? <motion.kbd key={pressed + Date.now()} initial={{ scale: 0.4, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }} className="keycap" data-active="true" style={{ minWidth: "3.5rem", height: "3.5rem", fontSize: "1.4rem" }}>{keyLabel(pressed)}</motion.kbd>
            : <span className="text-sm text-muted-foreground">Waiting for a key…</span>}
        </div>
      </section>

      {(Object.keys(GROUP_META) as ShortcutGroup[]).map((g) => (
        <section key={g} className="surface p-4">
          <h3 className="font-semibold">{GROUP_META[g].title} <span className="text-sm font-normal text-muted-foreground">· {GROUP_META[g].hint}</span></h3>
          <ul className="mt-2 divide-y">{SHORTCUTS.filter((s) => s.group === g).map((s, i) => (
            <motion.li key={s.id} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.03 }} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3">
              <span className="w-40 shrink-0"><Keycaps keys={s.keys} active={s.keys.length === 1 && pressed === s.keys[0] ? 1 : 0} /></span>
              <div className="min-w-0 flex-1"><p className="text-sm font-medium">{s.label}</p><p className="text-xs text-muted-foreground">{s.use}</p></div>
              <Switch checked={opts.groups[g] && !off.has(s.id)} disabled={!opts.groups[g] || !opts.enabled} onCheckedChange={(v) => change({ ...opts, off: v ? opts.off.filter((x) => x !== s.id) : [...opts.off, s.id] })} aria-label={`${s.label} shortcut`} />
            </motion.li>))}</ul>
        </section>))}
    </div>
  );
}
