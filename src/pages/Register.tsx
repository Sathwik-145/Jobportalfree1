import { useState } from "react";
import AuthShell from "@/components/AuthShell";
import VerifyPending from "@/components/VerifyPending";
import { serviceLimitMessage } from "@/lib/rateGate";
import { Link, useNavigate } from '@/lib/router-compat';
import { supabase } from "@/lib/db-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Mail, Lock, User, Phone, GraduationCap, Home, Eye, EyeOff } from "lucide-react";
import logo from "@/assets/logo.png";
import { notifyAdmin } from '@/lib/notifyAdmin';

const Register = () => {
  const [form, setForm] = useState({ email: "", password: "", fullName: "", phone: "", college: "", degree: "" });
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState<{ email: string; password: string; sendFailed?: boolean } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  const update = (key: string, value: string) => setForm((p) => ({ ...p, [key]: value }));

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.password.length < 6) {
      toast({ title: "Error", description: "Password must be at least 6 characters", variant: "destructive" });
      return;
    }
    setLoading(true);
    // The server counts the attempt against the sign-up limit and, when it can, creates the account without the sign-in service's own email limit.
    let created = false;
    try {
      const r = await fetch("/api/public/signup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.email, password: form.password, fullName: form.fullName, phone: form.phone, college: form.college, degree: form.degree }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 429) { toast({ title: "Too many attempts", description: j?.message || "Please wait a few minutes and try again.", variant: "destructive" }); setLoading(false); return; }
      if (!r.ok && j?.error) { toast({ title: "Registration failed", description: j.error, variant: "destructive" }); setLoading(false); return; }
      if (j?.mode === "pending") {
        const sent = await fetch("/api/public/send-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.email }) }).catch(() => null);
        setPending({ email: form.email, password: form.password, sendFailed: !sent || (!sent.ok && sent.status !== 429) });
        setLoading(false); return;
      }
      created = j?.mode === "created";
    } catch { /* fall back to the normal sign-up */ }
    const { data, error } = created
      ? await supabase.auth.signInWithPassword({ email: form.email, password: form.password })
      : await supabase.auth.signUp({
      email: form.email,
      password: form.password,
      options: { data: { full_name: form.fullName, phone: form.phone, college: form.college, degree: form.degree }, emailRedirectTo: `${window.location.origin}/login` },
    });
    if (error) {
      const limited = serviceLimitMessage(error, form.email);
      toast({ title: limited ? "Rate limit exceeded" : "Registration failed", description: limited || error.message, variant: "destructive" });
    } else if (data.user) {
      notifyAdmin('user_registered');
      const existingLogin = !created && Array.isArray(data.user.identities) && data.user.identities.length === 0;
      // No session after sign-up means the account still has to be verified. The profile cannot be read without a session,
      // so do not depend on it: ask the server to send our own verification link right away.
      const needsVerify = !existingLogin && (!data.session || (await supabase.from("profiles").select("email_verified").eq("user_id", data.user.id).maybeSingle()).data?.email_verified === false);
      if (needsVerify) {
        const sent = await fetch("/api/public/send-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.email }) }).catch(() => null);
        const sendFailed = !sent || (!sent.ok && sent.status !== 429);
        if (data.session) await supabase.auth.signOut();
        setPending({ email: form.email, password: form.password, sendFailed });
        setLoading(false);
        return;
      }
      if (!created && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        toast({ title: "Already registered", description: "This email already has an account. Log in; if it is not verified yet we will send a new link.", variant: "destructive" });
        setLoading(false); return;
      }
      // Update profile with extra info
      await supabase.from("profiles").update({
        phone: form.phone || null,
        college: form.college || null,
        degree: form.degree || null,
        full_name: form.fullName,
      }).eq("user_id", data.user.id);
      toast({ title: "Welcome!", description: "Account created successfully" });
      navigate("/");
    }
    setLoading(false);
  };

  return (
    <AuthShell title={pending ? "Verify your email" : "Create your free account"} subtitle={pending ? "One quick step before you start." : "Takes a minute. No fees, ever."}>
        {pending ? <VerifyPending sendFailed={!!pending.sendFailed} email={pending.email} password={pending.password} onBack={() => setPending(null)} /> : <div>
          <form onSubmit={handleRegister} className="space-y-4">
            <div className="space-y-2">
              <Label>Full Name *</Label>
              <div className="relative">
                <User className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="John Doe" className="pl-9" value={form.fullName} onChange={(e) => update("fullName", e.target.value)} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Email *</Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
                <Input type="email" placeholder="you@example.com" className="pl-9" value={form.email} onChange={(e) => update("email", e.target.value)} required />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Password *</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
                <Input type={showPassword ? "text" : "password"} placeholder="Min 6 characters" className="pl-9 pr-10" value={form.password} onChange={(e) => update("password", e.target.value)} required />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-3.5 text-muted-foreground hover:text-foreground">
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Phone</Label>
              <div className="relative">
                <Phone className="absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="+1 234 567 890" className="pl-9" value={form.phone} onChange={(e) => update("phone", e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>College</Label>
                <Input placeholder="MIT" value={form.college} onChange={(e) => update("college", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Degree</Label>
                <Input placeholder="B.Tech CS" value={form.degree} onChange={(e) => update("degree", e.target.value)} />
              </div>
            </div>
            <Button type="submit" size="lg" className="w-full" disabled={loading}>
              {loading ? "Creating account..." : "Create Account"}
            </Button>
          </form>
          <div className="mt-4 text-center text-sm text-muted-foreground">
            Already have an account?{" "}
            <Link to="/login" className="text-primary hover:underline font-medium">Sign In</Link>
          </div>
        </div>}
      </AuthShell>
  );
};

export default Register;
