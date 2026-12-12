import { useCallback, useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { Copy, ExternalLink, Lock, Plus, Trash2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import PageHeader from "@/components/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useFeature } from "@/hooks/useFeature";
import { supabase } from "@/lib/db-client";
import { chatLink, cleanChatName, createChat, getMembers, isValidChatName, removeMember, setMember, shortLinkText, type Member } from "@/lib/privateChat";

type Row = { id: string; slug: string; title: string; created_at: string };

export default function PrivateChats() {
  const { user } = useAuth();
  const feat = useFeature("private-chat");
  const [rows, setRows] = useState<Row[]>([]);
  const [name, setName] = useState("");
  const [people, setPeople] = useState<Member[]>([{ email: "", password: "" }, { email: "", password: "" }]);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ slug: string; link: string; people: Member[] } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [members, setMembers] = useState<string[]>([]);
  const [addEmail, setAddEmail] = useState("");
  const [addPw, setAddPw] = useState("");

  useEffect(() => { if (user?.email) setPeople((p) => p[0].email ? p : [{ ...p[0], email: user.email! }, ...p.slice(1)]); }, [user?.email]);
  const refresh = useCallback(async () => {
    if (!user) return;
    const { data } = await (supabase as any).from("private_chats").select("id,slug,title,created_at").order("created_at", { ascending: false });
    setRows((data as Row[]) || []);
  }, [user]);
  useEffect(() => { refresh(); }, [refresh]);

  const copy = async (text: string, what: string) => { try { await navigator.clipboard.writeText(text); toast.success(`${what} copied`); } catch { toast.error("Could not copy"); } };
  const setPerson = (i: number, patch: Partial<Member>) => setPeople((p) => p.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const filled = people.filter((p) => p.email.trim() || p.password);
  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidChatName(name)) return toast.error("Chat name: 3 to 30 characters, small letters, numbers and dashes.");
    if (filled.length < 2) return toast.error("Add yourself and at least one other person, each with an email and a password.");
    setBusy(true);
    try { const slug = await createChat(name, filled); setCreated({ slug, link: chatLink(slug), people: filled }); setName(""); setPeople([{ email: user?.email || "", password: "" }, { email: "", password: "" }]); refresh(); }
    catch (err: any) { toast.error(err.message, { duration: 9000 }); }
    setBusy(false);
  };
  const remove = async (r: Row) => {
    if (!window.confirm(`Delete “${r.slug}” and all its messages?`)) return;
    const { error } = await (supabase as any).from("private_chats").delete().eq("id", r.id);
    if (error) toast.error("Could not delete"); else { toast.success("Chat deleted"); setOpen(null); refresh(); }
  };
  const toggle = async (r: Row) => { if (open === r.slug) return setOpen(null); setOpen(r.slug); setMembers(await getMembers(r.slug)); setAddEmail(""); setAddPw(""); };
  const addOne = async (slug: string) => {
    try { await setMember(slug, addEmail, addPw); toast.success("Saved. Send them the link and this password."); setMembers(await getMembers(slug)); setAddEmail(""); setAddPw(""); }
    catch (err: any) { toast.error(err.message); }
  };
  const messageFor = (link: string, m: Member) => `Join my private chat\nLink: ${link}\nEmail: ${m.email}\nPassword: ${m.password}`;

  const shell = (children: React.ReactNode) => <div className="dark min-h-screen bg-background text-foreground"><Navbar /><main className="container max-w-3xl px-4 py-8">{children}</main><Footer /></div>;
  if (!feat.ready) return null;
  if (!feat.on) return shell(<div className="surface p-8 text-center"><h1 className="font-display text-2xl font-bold">Private chat isn't available yet</h1><p className="mt-2 text-muted-foreground">Check back soon.</p></div>);
  if (!user) return shell(<div className="surface p-8 text-center"><h1 className="font-display text-2xl font-bold">Private chat</h1><p className="mt-2 text-muted-foreground">Sign in to create a chat.</p><Link to="/login" className="btn-pill btn-pill-accent mt-5 inline-flex h-11 text-sm">Sign in</Link></div>);

  return shell(<>
    <PageHeader icon={Lock} eyebrow={feat.preview ? "Private chat · Preview" : "Private chat"} title="Chat privately with anyone" description="Give your chat a unique name, then add each person with their own email and password. Send them the chat link and their password. They see only that chat — not the rest of the website." />
    <form onSubmit={create} className="surface space-y-4 p-5">
      <h2 className="font-semibold">New chat</h2>
      <div>
        <label className="text-sm font-medium" htmlFor="chat-name">Unique chat name</label>
        <Input id="chat-name" required minLength={3} maxLength={30} value={name} onChange={(e) => setName(cleanChatName(e.target.value))} placeholder="e.g. priya-interview" autoComplete="off" className="mt-1.5" />
        <p className="mt-1 break-all font-mono text-xs text-primary">{shortLinkText(chatLink(name || "your-chat-name"))}</p>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-medium">Who can enter <span className="font-normal text-muted-foreground">— each person gets their own password</span></p>
        {people.map((p, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <Input type="email" value={p.email} onChange={(e) => setPerson(i, { email: e.target.value })} placeholder={i === 0 ? "Your email" : "Their email"} aria-label={i === 0 ? "Your email" : `Email of person ${i + 1}`} autoComplete="off" />
            <Input type="text" value={p.password} onChange={(e) => setPerson(i, { password: e.target.value })} placeholder={i === 0 ? "Your password (6+ characters)" : "Their password (6+ characters)"} aria-label={`Password for person ${i + 1}`} autoComplete="off" />
            {i > 1 ? <Button type="button" variant="ghost" size="icon" aria-label="Remove this person" onClick={() => setPeople((x) => x.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></Button> : <span className="hidden sm:block sm:w-10" />}
          </div>))}
        <Button type="button" variant="outline" size="sm" className="gap-1" onClick={() => setPeople((x) => (x.length < 20 ? [...x, { email: "", password: "" }] : x))}><Plus className="h-4 w-4" /> Add another person</Button>
        <p className="text-xs text-muted-foreground">The first row is you. The first time, each person opens the link and enters their email and password. After that their device remembers the email and only asks for the password.</p>
      </div>
      <Button type="submit" disabled={busy} className="gap-2">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create chat</Button>
    </form>
    {created && <div className="surface mt-4 space-y-3 border-emerald-500/40 p-5" role="status">
      <p className="font-semibold text-emerald-500">Chat created. Send each person the link and their own password:</p>
      <p className="break-all rounded-lg bg-muted p-2.5 font-mono text-sm select-all">{shortLinkText(created.link)}</p>
      <ul className="space-y-2">{created.people.map((m) => (
        <li key={m.email} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm"><span className="min-w-0"><b className="block truncate">{m.email}</b><span className="text-muted-foreground">Password: <b className="text-foreground">{m.password}</b></span></span>
          <Button size="sm" variant="outline" className="gap-1" onClick={() => copy(messageFor(created.link, m), "Message")}><Copy className="h-4 w-4" /> Copy message</Button></li>))}</ul>
      <a href={created.link} target="_blank" rel="noopener noreferrer"><Button size="sm" className="gap-1"><ExternalLink className="h-4 w-4" /> Open chat</Button></a>
      <p className="text-xs text-muted-foreground">Passwords are shown only now. You can set a new password for anyone later under “Your chats”.</p>
    </div>}
    <section className="mt-8"><p className="eyebrow mb-3">Your chats</p>
      {rows.length === 0 ? <p className="text-sm text-muted-foreground">No chats yet.</p> : (
        <ul className="space-y-2">{rows.map((r) => (
          <li key={r.id} className="surface px-4 py-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0"><b className="block truncate">{r.slug}</b><span className="block truncate font-mono text-xs text-primary select-all">{shortLinkText(chatLink(r.slug))}</span><span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString()}</span></div>
              <div className="flex gap-2"><Button size="sm" variant="outline" className="gap-1" onClick={() => copy(chatLink(r.slug), "Link")}><Copy className="h-4 w-4" /> Link</Button>
                <a href={chatLink(r.slug)} target="_blank" rel="noopener noreferrer"><Button size="sm" variant="outline" className="gap-1"><ExternalLink className="h-4 w-4" /> Open</Button></a>
                <Button size="sm" variant="outline" onClick={() => toggle(r)}>{open === r.slug ? "Hide people" : "People"}</Button>
                <Button size="icon" variant="ghost" aria-label={`Delete ${r.slug}`} onClick={() => remove(r)}><Trash2 className="h-4 w-4 text-destructive" /></Button></div></div>
            {open === r.slug && <div className="mt-3 space-y-2 border-t pt-3">
              {members.length === 0 && <p className="text-xs text-muted-foreground">No one added (this chat was made before per-person passwords).</p>}
              {members.map((m) => <div key={m} className="flex items-center justify-between gap-2 text-sm"><span className="truncate">{m}</span><Button size="sm" variant="ghost" className="text-destructive" onClick={async () => { try { await removeMember(r.slug, m); setMembers(await getMembers(r.slug)); } catch (e: any) { toast.error(e.message); } }}>Remove</Button></div>)}
              <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]"><Input type="email" value={addEmail} onChange={(e) => setAddEmail(e.target.value)} placeholder="Email (new or existing person)" aria-label="Email to add" autoComplete="off" />
                <Input value={addPw} onChange={(e) => setAddPw(e.target.value)} placeholder="Password (sets or resets)" aria-label="Password to set" autoComplete="off" />
                <Button size="sm" disabled={!addEmail || addPw.length < 6} onClick={() => addOne(r.slug)}>Save</Button></div>
            </div>}
          </li>))}</ul>)}
    </section>
  </>);
}
