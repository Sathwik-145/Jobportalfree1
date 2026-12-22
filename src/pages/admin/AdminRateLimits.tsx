import { useCallback, useEffect, useState } from "react";
import { Gauge, ShieldOff, RotateCcw, RefreshCw, Trash2, UserCheck, Loader2, Info } from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { mailRequestHeaders } from "@/exam/lib/mailRequest";
import { RATE_ACTIONS, formatWait, normalizeRateConfig, type RateConfig, type RateEntry } from "@/lib/rate-limit";
import { useDirty } from "@/hooks/useDirty";
import { UnsavedChangesPrompt } from "@/components/UnsavedChanges";

type Overview = { config: RateConfig; entries: RateEntry[]; exempt: string[]; now: number; serverKey?: boolean };
const LABELS: Record<string, string> = { signup: "Creating accounts", login: "Signing in", verify_email: "Verification emails", supabase_limit: "Sign-in service limit" };
const when = (t: number) => new Date(t).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

export default function AdminRateLimits() {
  const [data, setData] = useState<Overview | null>(null);
  const [config, setConfig] = useState<RateConfig>(normalizeRateConfig(null));
  const [busy, setBusy] = useState(false);
  const [who, setWho] = useState("");
  const { dirty, snapshot, markSaved, bind } = useDirty({ config });

  const call = useCallback(async (body: any, quiet = false): Promise<Overview | null> => {
    try {
      const r = await fetch("/api/public/rate-limits", { method: "POST", headers: await mailRequestHeaders(), body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || "Could not reach the server");
      return j;
    } catch (e: any) { if (!quiet) toast.error(e.message); return null; }
  }, []);
  const load = useCallback(async (first = false) => {
    const j = await call({ op: "list" }, !first);
    if (!j) return;
    setData(j);
    if (first) { const c = normalizeRateConfig(j.config); setConfig(c); markSaved({ config: c } as any); }
  }, [call]);
  useEffect(() => { load(true); const t = setInterval(() => load(false), 15000); return () => clearInterval(t); }, [load]);

  const act = async (body: any, ok: string) => { setBusy(true); const j = await call(body); setBusy(false); if (j) { setData(j); toast.success(ok); } };
  const save = async (quiet = false): Promise<boolean> => {
    const snap = snapshot(); const j = await call({ op: "config", config: normalizeRateConfig(config) });
    if (!j) return false; setData(j); markSaved(snap); if (!quiet) toast.success("Rate limits saved"); return true;
  };
  // Everything saves by itself shortly after you stop changing it.
  const [saving, setSaving] = useState<"idle" | "pending" | "saving" | "saved">("idle");
  useEffect(() => {
    if (!dirty) return;
    setSaving("pending");
    const t = setTimeout(async () => { setSaving("saving"); const ok = await save(true); setSaving(ok ? "saved" : "idle"); }, 900);
    return () => clearTimeout(t);
  }, [config]);
  const setRule = (id: string, patch: any) => setConfig(c => ({ ...c, rules: { ...c.rules, [id]: { ...(c.rules as any)[id], ...patch } } }));
  const now = data?.now || Date.now();
  const blocked = (data?.entries || []).filter(e => e.blockedUntil > now);
  const hasServiceLimit = (data?.entries || []).some(e => e.action === "supabase_limit");
  const exempt = new Set((data?.exempt || []).map(x => x.toLowerCase()));

  return (
    <div className="max-w-5xl space-y-6" {...bind}>
      <UnsavedChangesPrompt dirty={dirty} onSave={() => save()} />
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold"><Gauge className="h-6 w-6 text-primary" /> Rate limits</h1>
          <p className="text-sm text-muted-foreground">Stops one person from creating accounts, signing in or asking for verification emails again and again. You get an email when someone is blocked.</p>
        </div>
        <Button variant="outline" size="sm" onClick={() => load(false)}><RefreshCw className="mr-2 h-4 w-4" /> Refresh</Button>
      </div>

      <Card><CardContent className="space-y-5 p-5">
        <div className="flex items-center justify-between gap-4">
          <div><p className="font-semibold">Rate limiting</p><p className="text-sm text-muted-foreground">Turn everything off to remove all limits. Counting stops until you turn it on again.</p></div>
          <Switch checked={config.enabled} onCheckedChange={v => setConfig({ ...config, enabled: v })} aria-label="Rate limiting on or off" />
        </div>
        <div className={`grid gap-4 md:grid-cols-3 ${config.enabled ? "" : "pointer-events-none opacity-50"}`}>
          {RATE_ACTIONS.map(a => { const r = (config.rules as any)[a.id]; return (
            <div key={a.id} className="space-y-3 rounded-xl border p-4">
              <div className="flex items-center justify-between gap-2"><p className="font-semibold">{a.label}</p><Switch checked={r.enabled} onCheckedChange={v => setRule(a.id, { enabled: v })} aria-label={`${a.label} limit on or off`} /></div>
              <p className="text-xs text-muted-foreground">{a.hint}</p>
              <div className="flex items-center gap-2 text-sm">
                <Input type="number" min={1} max={1000} value={r.max} onChange={e => setRule(a.id, { max: e.target.value })} className="h-9 w-20" aria-label={`${a.label} attempts allowed`} /> attempts per
                <Input type="number" min={1} max={1440} value={r.windowMin} onChange={e => setRule(a.id, { windowMin: e.target.value })} className="h-9 w-20" aria-label={`${a.label} window in minutes`} /> min
              </div>
            </div>); })}
        </div>
        <p className="flex items-center gap-2 text-xs text-muted-foreground" aria-live="polite">{saving === "saving" || saving === "pending" ? <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving automatically…</> : <>All changes saved</>}</p>
      </CardContent></Card>

      <Card><CardContent className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><p className="font-semibold">Who has been limited {blocked.length ? <span className="ml-2 rounded-full bg-destructive/10 px-2 py-0.5 text-xs font-bold text-destructive">{blocked.length} blocked now</span> : null}</p>
            <p className="text-sm text-muted-foreground">Recent activity from the last day. “Reset” clears the count so they can try again straight away.</p></div>
          <Button variant="outline" size="sm" disabled={busy || !data?.entries.length} onClick={() => confirm("Reset the counts for everyone?") && act({ op: "reset-all" }, "Everyone was reset")}><RotateCcw className="mr-2 h-4 w-4" /> Reset everyone</Button>
        </div>
        {!data ? <p className="text-sm text-muted-foreground">Loading…</p> : !data.entries.length ? <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">Nobody has been limited. Activity shows up here as people sign up, sign in or request emails.</p> : (
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="p-2">What</th><th className="p-2">Email</th><th className="p-2">Address</th><th className="p-2">Attempts</th><th className="p-2">Status</th><th className="p-2">Last</th><th className="p-2" /></tr></thead>
              <tbody>{data.entries.map(e => { const isBlocked = e.blockedUntil > now; const free = (e.email && exempt.has(e.email)) || exempt.has(String(e.ip).toLowerCase()); return (
                <tr key={e.id} className="border-t align-top">
                  <td className="p-2 font-medium">{LABELS[e.action] || e.action}{e.note && <div className="text-xs font-normal text-muted-foreground">{e.note}</div>}</td>
                  <td className="p-2 break-all">{e.email || "—"}</td><td className="p-2 font-mono text-xs">{e.ip}</td>
                  <td className="p-2">{e.count}</td>
                  <td className="p-2">{isBlocked ? <span className="font-semibold text-destructive">Blocked · {formatWait((e.blockedUntil - now) / 1000)} left</span> : e.action === "supabase_limit" ? <span className="text-amber-600">Service limit hit</span> : <span className="text-muted-foreground">OK</span>}</td>
                  <td className="p-2 whitespace-nowrap text-xs text-muted-foreground">{when(e.last)}</td>
                  <td className="p-2"><div className="flex flex-wrap justify-end gap-1.5">
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => act({ op: "reset", id: e.id }, "Reset. They can try again now.")}><RotateCcw className="mr-1 h-3.5 w-3.5" />Reset</Button>
                    <Button size="sm" variant="outline" disabled={busy || free || !(e.email || e.ip)} onClick={() => act({ op: "exempt", who: e.email || e.ip, on: true }, "No limit for this person from now on")}><ShieldOff className="mr-1 h-3.5 w-3.5" />Remove limit</Button>
                  </div></td>
                </tr>); })}</tbody>
            </table>
          </div>)}
      </CardContent></Card>

      <Card><CardContent className="space-y-3 p-5">
        <div><p className="flex items-center gap-2 font-semibold"><UserCheck className="h-4 w-4 text-primary" /> People with no limit</p><p className="text-sm text-muted-foreground">An email or address listed here is never blocked. Good for yourself, a college lab or a trusted partner.</p></div>
        <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); if (!who.trim()) return; act({ op: "exempt", who, on: true }, "Added. No limit for them."); setWho(""); }}>
          <Input value={who} onChange={e => setWho(e.target.value)} placeholder="email or address, e.g. lab@college.edu" className="max-w-sm" aria-label="Email or address to exempt" />
          <Button type="submit" disabled={busy || !who.trim()}>Remove limit</Button>
        </form>
        <div className="flex flex-wrap gap-2">
          {(data?.exempt || []).map(x => <span key={x} className="inline-flex items-center gap-1.5 rounded-full border bg-muted/50 py-1 pl-3 pr-1.5 text-xs">{x}<button type="button" aria-label={`Apply limits to ${x} again`} onClick={() => act({ op: "exempt", who: x, on: false }, "Limits apply to them again")} className="grid h-5 w-5 place-items-center rounded-full hover:bg-destructive/10 hover:text-destructive"><Trash2 className="h-3 w-3" /></button></span>)}
          {!data?.exempt.length && <p className="text-sm text-muted-foreground">Nobody yet.</p>}
        </div>
        <form className="flex flex-wrap items-center gap-2 border-t pt-3" onSubmit={e => { e.preventDefault(); const w = (e.currentTarget.elements.namedItem("rw") as HTMLInputElement).value; if (w.trim()) act({ op: "reset-person", who: w }, "Reset for that person"); }}>
          <span className="text-sm font-medium">Reset one person:</span>
          <Input name="rw" placeholder="email or address" className="max-w-xs" aria-label="Email or address to reset" /><Button type="submit" variant="outline" disabled={busy}><RotateCcw className="mr-2 h-4 w-4" />Reset</Button>
        </form>
      </CardContent></Card>

      <div className="flex gap-3 rounded-xl border border-primary/20 bg-primary/5 p-4 text-sm text-muted-foreground"><Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="space-y-2">
          <p><b className="text-foreground">Sign-ups skip the sign-in service’s email limit: {data?.serverKey ? <span className="text-success">Yes</span> : <span className="text-destructive">No</span>}.</b>{" "}
            {data?.serverKey ? "New accounts are created by the site itself, and the verification email goes out through your own email sender."
              : "To turn this on, add SUPABASE_SERVICE_ROLE_KEY as a Secret in Cloudflare → Settings → Variables and Secrets, then redeploy. Until then new sign-ups use the sign-in service’s own email, which has its own small limit."}</p>
          {hasServiceLimit && <p>The table above shows “Sign-in service limit”. That limit lives in your Supabase project (Authentication → Rate Limits), so it cannot be reset here. Press Reset on that row to clear it from this list.</p>}
        </div></div>
    </div>
  );
}
