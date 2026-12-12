import { useCallback, useEffect, useRef, useState } from "react";
import { Lock, Send, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { fetchMessages, openChat, sendMessage, statusText, type ChatCreds, type ChatMessage } from "@/lib/privateChat";

const key = (slug: string) => `private-chat-${slug}`;
const idKey = (slug: string) => `private-chat-me-${slug}`;
/** The email and name are remembered on this device, so next time only the password is asked. */
const loadMe = (slug: string): { email?: string; name?: string } => { try { return JSON.parse(localStorage.getItem(idKey(slug)) || "{}"); } catch { return {}; } };
const keepMe = (slug: string, email: string, name: string) => { try { localStorage.setItem(idKey(slug), JSON.stringify({ email, name })); } catch { /* storage unavailable */ } };
const forgetMe = (slug: string) => { try { localStorage.removeItem(idKey(slug)); } catch { /* ignore */ } };
const load = (slug: string): Partial<ChatCreds> => { try { return JSON.parse(sessionStorage.getItem(key(slug)) || "{}"); } catch { return {}; } };
const keep = (c: ChatCreds) => { try { sessionStorage.setItem(key(c.slug), JSON.stringify(c)); } catch { /* storage unavailable */ } };
const forget = (slug: string) => { try { sessionStorage.removeItem(key(slug)); } catch { /* ignore */ } };
const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

/** Stand-alone page: only the chat. No site menu or footer. Needs the link, an email and the password. */
export default function ChatRoom({ slug: rawSlug }: { slug: string }) {
  const slug = rawSlug.toLowerCase();
  const saved = load(slug);
  const me = loadMe(slug);
  const [remembered, setRemembered] = useState(!!me.email);
  const [email, setEmail] = useState(saved.email || me.email || "");
  const [name, setName] = useState(saved.name || me.name || "");
  const [password, setPassword] = useState("");
  const [creds, setCreds] = useState<ChatCreds | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const lastId = useRef(0);
  const endRef = useRef<HTMLDivElement>(null);

  const enter = useCallback(async (c: ChatCreds) => {
    setBusy(true); setError("");
    const r = await openChat(c);
    setBusy(false);
    if (r.status !== "ok") { setError(r.status === "error" ? statusText("") : statusText(r.status)); forget(slug); return; }
    keep(c); keepMe(slug, c.email, c.name); lastId.current = 0; setMessages([]); setTitle(r.title || "Private chat"); setCreds(c);
  }, [slug]);

  // Come back to the same chat after a refresh in this tab.
  useEffect(() => { if (saved.password && saved.email) enter({ slug, password: saved.password, email: saved.email, name: saved.name || "" }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  useEffect(() => {
    if (!creds) return;
    let stop = false;
    const tick = async () => {
      const r = await fetchMessages(creds, lastId.current);
      if (stop) return;
      if (r.status === "ok" && r.messages?.length) {
        lastId.current = r.messages[r.messages.length - 1].id;
        setMessages((m) => [...m, ...r.messages!]);
      } else if (r.status && !["ok", "error"].includes(r.status)) { setError(statusText(r.status)); setCreds(null); forget(slug); }
    };
    tick(); const t = setInterval(tick, 3000);
    return () => { stop = true; clearInterval(t); };
  }, [creds, slug]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages.length]);

  const send = async () => {
    if (!creds || !text.trim()) return;
    const body = text; setText("");
    const s = await sendMessage(creds, body);
    if (s !== "ok") { setError(statusText(s)); setText(body); return; }
    setError("");
    const r = await fetchMessages(creds, lastId.current);
    if (r.status === "ok" && r.messages?.length) { lastId.current = r.messages[r.messages.length - 1].id; setMessages((m) => [...m, ...r.messages!]); }
  };

  if (!creds) return (
    <div className="dark flex min-h-[100dvh] items-center justify-center bg-background p-4 text-foreground">
      <form onSubmit={(e) => { e.preventDefault(); enter({ slug, password, email: email.trim(), name: name.trim() }); }} className="surface w-full max-w-sm space-y-4 p-6">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary"><Lock className="h-6 w-6" /></div>
        <div className="text-center"><h1 className="font-display text-xl font-bold">{slug}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{remembered ? `Welcome back, ${name || email}. Enter your password to open the chat.` : "Enter your email and the password you were given."}</p></div>
        {!remembered && <>
          <Input type="email" required autoComplete="email" placeholder="Your email" value={email} onChange={(e) => setEmail(e.target.value)} aria-label="Your email" />
          <Input placeholder="Your name (shown in the chat)" maxLength={40} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-label="Your name" />
        </>}
        <Input type="password" required autoFocus={remembered} autoComplete="current-password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} aria-label="Password" />
        {error && <p role="alert" className="rounded-lg bg-destructive/10 p-2.5 text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full gap-2" disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} Open chat</Button>
        {remembered && <button type="button" className="block w-full text-center text-xs text-muted-foreground underline" onClick={() => { forgetMe(slug); setRemembered(false); setEmail(""); setName(""); setPassword(""); setError(""); }}>Not {email}? Use a different email</button>}
      </form>
    </div>
  );
  return (
    <div className="dark bg-muted/20 text-foreground"><div className="mx-auto flex h-[100dvh] max-w-2xl flex-col bg-background sm:border-x">
      <header className="flex items-center gap-3 border-b px-4 py-3"><div className="grid h-9 w-9 place-items-center rounded-xl bg-primary/10 text-primary"><Lock className="h-4 w-4" /></div>
        <div className="min-w-0 flex-1"><h1 className="truncate font-display text-base font-bold">{title}</h1><p className="truncate text-xs text-muted-foreground">Signed in as {creds.email}</p></div>
        <Button variant="ghost" size="sm" onClick={() => { forget(slug); setCreds(null); setPassword(""); }}>Leave</Button></header>
      <div className="flex-1 space-y-2 overflow-y-auto px-4 py-4" aria-live="polite">
        {!messages.length && <p className="pt-10 text-center text-sm text-muted-foreground">No messages yet. Say hello 👋</p>}
        {messages.map((m) => { const mine = m.email === creds.email.toLowerCase(); return (
          <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}><div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${mine ? "bg-primary text-primary-foreground" : "bg-muted"}`}>
            {!mine && <p className="mb-0.5 text-[11px] font-semibold opacity-70">{m.name}</p>}<p className="whitespace-pre-wrap break-words">{m.body}</p><p className="mt-0.5 text-right text-[10px] opacity-60">{time(m.at)}</p></div></div>); })}
        <div ref={endRef} />
      </div>
      {error && <p role="alert" className="mx-4 mb-2 rounded-lg bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 border-t p-3">
        <Textarea rows={1} value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="Write a message…" aria-label="Message" className="min-h-10 resize-none"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
        <Button type="submit" size="icon" aria-label="Send" disabled={!text.trim()}><Send className="h-4 w-4" /></Button>
      </form>
    </div></div>
  );
}
