import { useEffect, useState } from "react";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { CHAT_OPTION_DEFAULTS, CHAT_OPTION_GROUPS, LOCK_PRESETS, clampLockMinutes, loadChatOptions, saveChatOption, type ChatOptionKey, type ChatOptions } from "@/lib/privateChat";

/** On/off switches for every chat feature. Saved the moment you flip one. */
export default function AdminChatControls() {
  const [opts, setOpts] = useState<ChatOptions | null>(null);
  const [busy, setBusy] = useState<ChatOptionKey | null>(null);
  const [custom, setCustom] = useState("");
  useEffect(() => { loadChatOptions().then(setOpts); }, []);
  const flip = async (key: ChatOptionKey, on: boolean) => {
    if (!opts) return;
    setBusy(key); const before = opts; setOpts({ ...opts, [key]: on });
    try { setOpts(await saveChatOption(key, on)); toast.success(on ? "Turned on" : "Turned off"); }
    catch (e: any) { setOpts(before); toast.error(e?.message || "Could not save"); }
    setBusy(null);
  };
  const setLock = async (n: number) => {
    try { setOpts(await saveChatOption("lock_minutes", n)); setCustom(""); toast.success(`Chats lock after ${clampLockMinutes(n)} minute${clampLockMinutes(n) === 1 ? "" : "s"} idle`); }
    catch (e: any) { toast.error(e?.message || "Could not save"); }
  };
  const setAll = async (on: boolean) => {
    if (!opts) return;
    for (const g of CHAT_OPTION_GROUPS) for (const i of g.items) if (opts[i.key] !== on) await saveChatOption(i.key, on).then(setOpts).catch(() => {});
    toast.success(on ? "Everything turned on" : "Everything turned off");
  };
  if (!opts) return <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>;
  const off = Object.entries(opts).filter(([, v]) => !v).length;
  return (
    <div className="space-y-5">
      <div className="surface flex flex-wrap items-center justify-between gap-3 p-4">
        <p className="flex items-center gap-2 text-sm"><ShieldCheck className="h-4 w-4 text-primary" /> {off ? <><b>{off}</b> feature{off === 1 ? "" : "s"} turned off.</> : "Every chat feature is on."} Changes apply to everyone within a few seconds.</p>
        <div className="flex gap-2 text-sm"><button type="button" className="rounded-lg border px-3 py-1.5 hover:bg-muted" onClick={() => setAll(true)}>Turn all on</button><button type="button" className="rounded-lg border px-3 py-1.5 hover:bg-muted" onClick={() => setAll(false)}>Turn all off</button></div>
      </div>
      <section className="surface p-4">
        <h3 className="mb-1 font-semibold">Auto-lock time</h3>
        <p className="mb-3 text-xs text-muted-foreground">How long a chat can sit idle (no clicks, typing or scrolling) before it hides itself and asks for the password. {opts.auto_lock ? "" : "Auto-lock is turned off below, so this has no effect right now."}</p>
        <div className="flex flex-wrap items-center gap-2">
          {LOCK_PRESETS.map((m) => <button key={m} type="button" onClick={() => setLock(m)} aria-pressed={opts.lock_minutes === m} className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${opts.lock_minutes === m ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{m} min</button>)}
          <form className="flex items-center gap-2" onSubmit={(e) => { e.preventDefault(); if (custom) setLock(Number(custom)); }}>
            <input type="number" min={1} max={240} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Custom" aria-label="Custom minutes" className="h-9 w-24 rounded-lg border bg-background px-3 text-sm" />
            <button type="submit" disabled={!custom} className="rounded-lg border px-3 py-1.5 text-sm font-semibold hover:bg-muted disabled:opacity-50">Set minutes</button>
          </form>
        </div>
        <p className="mt-3 text-xs">Now: chats lock after <b>{opts.lock_minutes} minute{opts.lock_minutes === 1 ? "" : "s"}</b> of no activity. New people are told this when they sign up.</p>
      </section>
      {CHAT_OPTION_GROUPS.map((g) => (
        <section key={g.title} className="surface p-4">
          <h3 className="mb-2 font-semibold">{g.title}</h3>
          <ul className="divide-y">{g.items.map((i) => (
            <li key={i.key} className="flex items-center justify-between gap-4 py-3">
              <div className="min-w-0"><p className="text-sm font-medium">{i.label} {i.server && <span className="ml-1 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary" title="Also blocked by the database, not only hidden">Enforced</span>}</p><p className="text-xs text-muted-foreground">{i.hint}</p></div>
              <Switch checked={opts[i.key] ?? CHAT_OPTION_DEFAULTS[i.key]} disabled={busy === i.key} onCheckedChange={(v) => flip(i.key, v)} aria-label={i.label} />
            </li>))}</ul>
        </section>))}
      <p className="text-xs text-muted-foreground">To switch the whole chat feature on or off, use Admin → Website → Feature releases → Private chat.</p>
    </div>
  );
}
