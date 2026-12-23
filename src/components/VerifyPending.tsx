import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "@/lib/router-compat";
import { motion } from "framer-motion";
import { MailCheck, RefreshCw, ArrowLeft, ExternalLink, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/lib/db-client";
import { toast } from "sonner";
import { inboxLink, onVerified, resendWait } from "@/lib/verifyFlow";
import { formatWait } from "@/lib/rate-limit";
import { startAdminSession } from "@/lib/adminSessions";
import { notifyAdmin } from "@/lib/notifyAdmin";

/**
 * Shown after sign-up (or a sign-in with an unverified email). It waits for the email link to be clicked, on this device or any other,
 * and signs the person in automatically. The password stays in memory only; it is never saved.
 */
export default function VerifyPending({ email, password, onBack, sendFailed = false }: { email: string; password: string; onBack: () => void; sendFailed?: boolean }) {
  const navigate = useNavigate();
  const [lastSent, setLastSent] = useState(Date.now());
  const [now, setNow] = useState(Date.now());
  const [sending, setSending] = useState(false);
  const [mailProblem, setMailProblem] = useState(sendFailed);
  const [signingIn, setSigningIn] = useState(false);
  const busy = useRef(false);
  const done = useRef(false);

  const tryLogin = useCallback(async () => {
    if (busy.current || done.current) return;
    busy.current = true;
    try {
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) return;
      const { data: prof } = await supabase.from("profiles").select("email_verified").eq("user_id", data.user.id).maybeSingle();
      if (prof && prof.email_verified === false) { await supabase.auth.signOut(); return; }
      done.current = true; setSigningIn(true);
      const { data: roles } = await supabase.from("user_roles").select("role").eq("user_id", data.user.id);
      const r = (roles || []).map((x: any) => x.role);
      const admin = r.includes("admin") || r.includes("subadmin");
      if (admin) await startAdminSession(data.user.id, data.user.email || email).catch(() => {});
      notifyAdmin("user_login");
      toast.success("Email verified — you're signed in. Welcome!");
      navigate(admin ? "/admin" : "/");
    } finally { busy.current = false; }
  }, [email, password, navigate]);

  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(tryLogin, 10000);
    const onFocus = () => tryLogin();
    window.addEventListener("focus", onFocus); document.addEventListener("visibilitychange", onFocus);
    const off = onVerified(tryLogin);
    return () => { clearInterval(tick); clearInterval(poll); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onFocus); off(); };
  }, [tryLogin]);

  const wait = resendWait(lastSent, now);
  const resend = async () => {
    setSending(true);
    try {
      const r = await fetch("/api/public/send-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      if (r.ok) { toast.success("A new link is on its way"); setLastSent(Date.now()); setMailProblem(false); }
      else if (r.status === 429) { const j = await r.json().catch(() => ({})); toast.error(`Too many emails requested. Try again in ${formatWait(Number(j?.retryAfterSec) || 60)}.`); setLastSent(Date.now()); }
      else { setMailProblem(true); toast.error("We could not send the email right now."); }
    } catch { toast.error("Could not send the email. Check your connection."); }
    setSending(false);
  };
  const inbox = inboxLink(email);

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .45 }} className="space-y-6 text-center" aria-live="polite">
      <motion.div animate={{ y: [0, -6, 0] }} transition={{ repeat: Infinity, duration: 2.6, ease: "easeInOut" }} className="mx-auto grid h-20 w-20 place-items-center rounded-3xl bg-primary/10 text-primary ring-8 ring-primary/5">
        <MailCheck className="h-10 w-10" />
      </motion.div>
      <div>
        <h2 className="font-display text-2xl font-extrabold">Check your inbox</h2>
        <p className="mt-2 text-sm text-muted-foreground">We sent a verification link to</p>
        <p className="mt-1 break-all font-semibold">{email}</p>
      </div>
      {mailProblem && <p role="alert" className="mx-auto max-w-sm rounded-xl border border-warning/40 bg-warning/10 p-3 text-left text-sm">We could not send the email right now. The site admin has been told and can approve your account directly. You can also press “Resend email” below, then sign in once you are approved.</p>}
      <ol className="mx-auto max-w-xs space-y-2 text-left text-sm">
        {["Open the email from us", "Click the “Verify my email” link", "You're signed in automatically"].map((t, i) => (
          <li key={t} className="flex items-center gap-3"><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary text-xs font-bold text-primary-foreground">{i + 1}</span>{t}</li>
        ))}
      </ol>
      <div className="flex items-center justify-center gap-2 rounded-xl bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" /> {signingIn ? "Verified — signing you in…" : "Waiting for you to click the link. Keep this page open."}
      </div>
      <div className="flex flex-col gap-2">
        {inbox && <a href={inbox.href} target="_blank" rel="noreferrer"><Button className="w-full gap-2"><ExternalLink className="h-4 w-4" />{inbox.label}</Button></a>}
        <Button variant={inbox ? "outline" : "default"} className="w-full gap-2" disabled={wait > 0 || sending} onClick={resend}>
          <RefreshCw className={`h-4 w-4 ${sending ? "animate-spin" : ""}`} />{wait > 0 ? `Resend email in ${wait}s` : "Resend the email"}
        </Button>
        <Button variant="ghost" className="w-full gap-2" onClick={onBack}><ArrowLeft className="h-4 w-4" /> Wrong email? Go back</Button>
      </div>
      <p className="text-xs text-muted-foreground">Can't find it? Check your spam folder. The link works for one day.</p>
    </motion.div>
  );
}
