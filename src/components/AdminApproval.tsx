import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/lib/db-client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, CardContent } from "@/components/ui/card";
import { ShieldCheck, Loader2, MailCheck, AlertTriangle, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { ADMIN_APPROVAL_EMAIL, ADMIN_APPROVAL_KEY } from "@/lib/adminApproval";

async function call(method: "GET" | "POST", body?: unknown) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("You are signed out. Sign in again.");
  const r = await fetch("/api/public/admin-approval", {
    method, headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json().catch(() => ({ error: `Approval service did not answer (status ${r.status}).` }));
  if (!r.ok || j.error) throw new Error(j.error || "Request failed");
  return j as { status?: string; enabled?: boolean; requests?: { id: string; email: string; created_at: string; expires_at: string }[] };
}

/** On/off switch shown in Admin Controls. */
export function AdminApprovalSwitch() {
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    supabase.from("site_settings").select("value").eq("key", ADMIN_APPROVAL_KEY).maybeSingle()
      .then(({ data }) => setEnabled((data?.value as any)?.enabled === true));
  }, []);
  const change = async (v: boolean) => {
    setBusy(true); setError("");
    try { await call("POST", { action: "settings", enabled: v }); setEnabled(v); toast.success(v ? "Admin sign-in approval is ON" : "Admin sign-in approval is OFF"); }
    catch (e) { const m = e instanceof Error ? e.message : "Could not save"; setError(m); toast.error(m); }
    finally { setBusy(false); }
  };
  return (
    <Card className="border-primary/30">
      <CardContent className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-3">
            <ShieldCheck className="w-6 h-6 text-primary shrink-0" />
            <div>
              <h2 className="font-semibold">Approve every admin sign-in</h2>
              <p className="text-sm text-muted-foreground">When on, a new admin sign-in stays blocked until you approve it from the email sent to <b>{ADMIN_APPROVAL_EMAIL}</b>.</p>
            </div>
          </div>
          <Switch aria-label="Approve every admin sign-in" checked={enabled} disabled={busy} onCheckedChange={change} />
        </div>
        {error && <p role="alert" className="text-sm text-destructive flex items-start gap-2 rounded-lg bg-destructive/10 p-3"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> Not working: {error}</p>}
      </CardContent>
    </Card>
  );
}

type Flow = { status: string; error: string; expiresAt?: string; retry: () => void };

/** Checks this sign-in, sends the approval email by itself when one is needed, and waits for the answer. */
function useApprovalFlow(): Flow {
  const [status, setStatus] = useState("loading");
  const [error, setError] = useState("");
  const [expiresAt, setExpiresAt] = useState<string | undefined>();
  const asked = useRef(false);

  const check = useCallback(async () => {
    try {
      const j: any = await call("GET");
      setStatus(j.status || "disabled"); setExpiresAt(j.expiresAt); setError("");
    } catch (e) {
      const m = e instanceof Error ? e.message : "";
      if (/setup|installed/i.test(m)) setStatus("disabled"); else { setError(m); setStatus("failed"); }
    }
  }, []);

  const request = useCallback(async () => {
    try {
      const j: any = await call("POST", { action: "request" });
      setStatus(j.status || "pending"); setExpiresAt(j.expiresAt); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not send the approval email"); setStatus("failed"); }
  }, []);

  useEffect(() => { check(); }, [check]);
  // A new or expired request sends the email automatically (once per request).
  useEffect(() => {
    if ((status === "required" || status === "expired") && !asked.current) { asked.current = true; request(); }
    if (status === "pending" || status === "approved") asked.current = false;
  }, [status, request]);
  useEffect(() => { if (status !== "pending") return; const t = setInterval(check, 5000); return () => clearInterval(t); }, [status, check]);

  return { status, error, expiresAt, retry: () => { asked.current = false; setStatus("loading"); check(); } };
}

const blocked = (status: string) => !["loading", "disabled", "approved"].includes(status);

function ApprovalScreen({ flow }: { flow: Flow }) {
  const { status, error, expiresAt, retry } = flow;
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const left = expiresAt ? Math.max(0, Math.floor((Date.parse(expiresAt) - now) / 1000)) : 0;
  const sending = status === "required" || status === "expired";
  const failed = status === "failed";
  const denied = status === "denied";
  const steps = [
    { done: !sending && !failed, text: sending ? "Sending the approval email…" : <>Approval email sent to <b>{ADMIN_APPROVAL_EMAIL}</b></> },
    { done: false, text: <>Open it and press <b>Review sign-in</b>, then <b>Approve</b></> },
    { done: false, text: "This page continues by itself" },
  ];
  return (
    <div className="relative grid min-h-screen place-items-center overflow-hidden bg-gradient-to-br from-primary/15 via-background to-accent/30 px-4 py-10">
      <div aria-hidden className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-primary/20 blur-3xl" />
      <div aria-hidden className="pointer-events-none absolute -bottom-24 -right-16 h-72 w-72 rounded-full bg-accent/30 blur-3xl" />
      <Card className="relative w-full max-w-md rounded-3xl border-border/60 shadow-2xl">
        <CardContent className="space-y-5 p-7 text-center sm:p-9">
          <div className={`mx-auto grid h-16 w-16 place-items-center rounded-2xl ${denied || failed ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>
            {denied || failed ? <AlertTriangle className="h-8 w-8" /> : <ShieldCheck className="h-8 w-8" />}
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold">{denied ? "Sign-in denied" : failed ? "Could not send the email" : "Approve this admin sign-in"}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {denied ? "This sign-in was denied. Sign out and sign in again to make a new request." : failed ? "The approval email could not be sent, so admin access stays locked." : "For your security, every admin sign-in must be approved from the owner's email."}
            </p>
          </div>
          {!denied && !failed && (
            <ol className="space-y-3 rounded-2xl bg-muted/50 p-4 text-left text-sm">
              {steps.map((st, i) => (
                <li key={i} className="flex items-start gap-3">
                  <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${st.done ? "bg-primary text-primary-foreground" : "bg-card text-muted-foreground ring-1 ring-border"}`}>
                    {st.done ? <CheckCircle2 className="h-3.5 w-3.5" /> : i === 0 && sending ? <Loader2 className="h-3 w-3 animate-spin" /> : i + 1}
                  </span>
                  <span>{st.text}</span>
                </li>
              ))}
            </ol>
          )}
          {status === "pending" && (
            <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin text-primary" /> Waiting for approval · expires in {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
          )}
          {error && <p role="alert" className="flex items-start gap-2 rounded-xl bg-destructive/10 p-3 text-left text-sm text-destructive"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {error}</p>}
          <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
            {failed && <Button onClick={retry}>Try again</Button>}
            <Button variant="ghost" onClick={async () => { await supabase.auth.signOut(); window.location.href = "/login"; }}>Sign out</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

/** Blocks the admin panel until this sign-in is approved (when the switch is on). */
export function AdminApprovalGate({ children }: { children: ReactNode }) {
  const flow = useApprovalFlow();
  if (flow.status === "loading") return <div className="py-24 flex justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  return blocked(flow.status) ? <ApprovalScreen flow={flow} /> : <>{children}</>;
}

function GuardInner() {
  const flow = useApprovalFlow();
  if (!blocked(flow.status)) return null;
  return <div className="fixed inset-0 z-[200] overflow-auto bg-background"><ApprovalScreen flow={flow} /></div>;
}

/** Right after an admin signs in, on any page: shows the approval screen until the sign-in is approved. */
export function AdminSignInGuard() {
  const { user, isAdmin } = useAuth();
  return user && isAdmin ? <GuardInner key={user.id} /> : null;
}

/** Pending admin sign-ins that can be approved right here on the website. */
export function PendingApprovals() {
  const [rows, setRows] = useState<{ id: string; email: string; created_at: string; expires_at: string }[]>([]);
  const [error, setError] = useState("");
  const [on, setOn] = useState(true);
  const load = async () => { try { const j = await call("POST", { action: "list" }); setRows(j.requests || []); setOn(j.enabled !== false); setError(""); } catch (e) { setError(e instanceof Error ? e.message : "Could not load"); } };
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, []);
  const decide = async (id: string, decision: "approved" | "denied") => {
    try { await call("POST", { action: "decide", id, decision }); toast.success(decision === "approved" ? "Sign-in approved" : "Sign-in denied"); load(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "Could not save"); }
  };
  return (
    <Card><CardContent className="p-5 space-y-3">
      <h2 className="font-semibold">Sign-ins waiting for approval</h2>
      <p className="text-sm text-muted-foreground">Approve here or from the email — either works. Refreshes every 15 seconds.</p>
      {error && <p role="alert" className="text-sm text-destructive flex items-start gap-2 rounded-lg bg-destructive/10 p-3"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> Not working: {error}</p>}
      {!error && !on && <p className="text-sm text-muted-foreground">Approval is off, so admins sign in straight away. Turn on the switch above to start approving sign-ins.</p>}
      {!error && on && !rows.length && <p className="text-sm text-muted-foreground">No sign-ins are waiting.</p>}
      {rows.map(r => <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3">
        <div className="text-sm"><b>{r.email}</b><br /><span className="text-muted-foreground">Asked {new Date(r.created_at).toLocaleString()} · expires {new Date(r.expires_at).toLocaleTimeString()}</span></div>
        <div className="flex gap-2"><Button size="sm" onClick={() => decide(r.id, "approved")}><CheckCircle2 className="w-4 h-4 mr-1" /> Approve</Button><Button size="sm" variant="outline" onClick={() => decide(r.id, "denied")}>Deny</Button></div>
      </div>)}
    </CardContent></Card>
  );
}
