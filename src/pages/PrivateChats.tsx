import { useCallback, useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { Copy, ExternalLink, Lock, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeader from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/contexts/AuthContext";
import { useFeature } from "@/hooks/useFeature";
import { supabase } from "@/lib/db-client";
import { chatLink, createChat, parseEmails, shortLinkText } from "@/lib/privateChat";

type Row = { id: string; slug: string; title: string; allowed_emails: string[]; created_at: string };

export default function PrivateChats() {
  const { user } = useAuth();
  const feat = useFeature("private-chat");
  const [rows, setRows] = useState<Row[]>([]);
  const [title, setTitle] = useState("");
  const [password, setPassword] = useState("");
  const [emails, setEmails] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ link: string; password: string } | null>(null);

  const refresh = useCallback(async () => {
    if (!user) return;
    const { data } = await (supabase as any).from("private_chats").select("id,slug,title,allowed_emails,created_at").order("created_at", { ascending: false });
    setRows((data as Row[]) || []);
  }, [user]);
  useEffect(() => { refresh(); }, [refresh]);

  const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); toast.success(`${what} copied`); } catch { toast.error("Could not copy"); } };
  const create = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { const slug = await createChat(title, password, parseEmails(emails)); setCreated({ link: chatLink(slug), password }); setTitle(""); setPassword(""); setEmails(""); refresh(); }
    catch (err: any) { toast.error(err.message); }
    setBusy(false);
  };
  const remove = async (r: Row) => {
    if (!window.confirm(`Delete “${r.title}” and all its messages?`)) return;
    const { error } = await (supabase as any).from("private_chats").delete().eq("id", r.id);
    if (error) toast.error("Could not delete"); else { toast.success("Chat deleted"); refresh(); }
  };

  const shell = (children: React.ReactNode) => <div className="dark min-h-screen bg-background text-foreground"><Navbar /><main className="container max-w-3xl px-4 py-8">{children}</main><Footer /></div>;
  if (!feat.ready) return null;
  if (!feat.on) return shell(<div className="surface p-8 text-center"><h1 className="font-display text-2xl font-bold">Private chat isn't available yet</h1><p className="mt-2 text-muted-foreground">Check back soon.</p></div>);
  if (!user) return shell(<div className="surface p-8 text-center"><h1 className="font-display text-2xl font-bold">Private chat</h1><p className="mt-2 text-muted-foreground">Sign in to create a chat.</p><Link to="/login" className="btn-pill btn-pill-accent mt-5 inline-flex h-11 text-sm">Sign in</Link></div>);

  return shell(<>
    <PageHeader icon={Lock} eyebrow={feat.preview ? "Private chat · Preview" : "Private chat"} title="Chat privately with anyone" description="Create a chat with a password, then send the link and the password to the person. They open the link, enter their email and the password, and see only that chat — not the rest of the website." />
    <form onSubmit={create} className="surface space-y-3 p-5">
      <h2 className="font-semibold">New chat</h2>
      <Input required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Chat name (e.g. Interview follow-up)" aria-label="Chat name" />
      <Input required type="text" minLength={6} maxLength={72} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (6 or more characters)" aria-label="Chat password" autoComplete="off" />
      <label className="block text-sm font-medium">Email of the person you are sharing with <span className="font-normal text-muted-foreground">(optional)</span></label>
      <p className="-mt-2 text-xs text-muted-foreground">Add one or more emails (separate with commas) so only they can get in. Leave empty and anyone who has the link and password can join.</p>
      <Textarea rows={2} value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="name@example.com" aria-label="Email of the person (optional)" />
      <Button type="submit" disabled={busy} className="gap-2">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create chat</Button>
    </form>
    {created && <div className="surface mt-4 space-y-2 border-emerald-500/40 p-5" role="status">
      <p className="font-semibold text-emerald-600">Chat created. Send these two things to the other person:</p>
      <p className="text-xs text-muted-foreground">Chat link</p>
      <p className="break-all rounded-lg bg-muted p-2.5 font-mono text-sm select-all">{shortLinkText(created.link)}</p>
      <p className="rounded-lg bg-muted p-2 text-sm">Password: <b>{created.password}</b></p>
      <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" className="gap-1" onClick={() => copy(`Join my private chat: ${created.link}\nPassword: ${created.password}`, "Message")}><Copy className="h-4 w-4" /> Copy link + password</Button>
        <a href={created.link} target="_blank" rel="noopener noreferrer"><Button size="sm" className="gap-1"><ExternalLink className="h-4 w-4" /> Open chat</Button></a></div>
      <p className="text-xs text-muted-foreground">For safety the password is not shown again later. If you forget it, create a new chat.</p>
    </div>}
    <section className="mt-8"><p className="eyebrow mb-3">Your chats</p>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">No chats yet.</p> : (
        <ul className="space-y-2">{rows.map((r) => (
          <li key={r.id} className="surface flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0"><b className="block truncate">{r.title}</b><span className="block truncate font-mono text-xs text-primary select-all">{shortLinkText(chatLink(r.slug))}</span><span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleDateString()}{r.allowed_emails.length ? ` · ${r.allowed_emails.length} allowed email(s)` : " · anyone with the password"}</span></div>
            <div className="flex gap-2"><Button size="sm" variant="outline" className="gap-1" onClick={() => copy(chatLink(r.slug), "Link")}><Copy className="h-4 w-4" /> Link</Button>
              <a href={chatLink(r.slug)} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="outline" className="gap-1"><ExternalLink className="h-4 w-4" /> Open</Button></a>
              <Button size="icon" variant="ghost" aria-label={`Delete ${r.title}`} onClick={() => remove(r)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div></li>))}</ul>)}
    </section>
  </>);
}
