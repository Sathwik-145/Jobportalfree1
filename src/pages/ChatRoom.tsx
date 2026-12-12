import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Eye, EyeOff, Loader2, Lock, MessageCircle, Send, ShieldCheck, UserPlus, LogIn, LogOut, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { fetchMessages, joinChat, openChat, sendMessage, statusText, type ChatCreds, type ChatMessage } from "@/lib/privateChat";

const key = (slug: string) => `private-chat-${slug}`;
const idKey = (slug: string) => `private-chat-me-${slug}`;
const loadSession = (slug: string): Partial<ChatCreds> => { try { return JSON.parse(sessionStorage.getItem(key(slug)) || "{}"); } catch { return {}; } };
const keepSession = (c: ChatCreds) => { try { sessionStorage.setItem(key(c.slug), JSON.stringify(c)); } catch { /* storage unavailable */ } };
const forgetSession = (slug: string) => { try { sessionStorage.removeItem(key(slug)); } catch { /* ignore */ } };
/** The email and name are remembered on this device, so next time only the password is asked. */
const loadMe = (slug: string): { email?: string; name?: string } => { try { return JSON.parse(localStorage.getItem(idKey(slug)) || "{}"); } catch { return {}; } };
const keepMe = (slug: string, email: string, name: string) => { try { localStorage.setItem(idKey(slug), JSON.stringify({ email, name })); } catch { /* storage unavailable */ } };
const forgetMe = (slug: string) => { try { localStorage.removeItem(idKey(slug)); } catch { /* ignore */ } };

const hue = (s: string) => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
const initial = (s: string) => (s.trim()[0] || "?").toUpperCase();
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const dayLabel = (iso: string) => {
  const d = new Date(iso), t = new Date();
  const same = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const y = new Date(t); y.setDate(t.getDate() - 1);
  return same(d, t) ? "Today" : same(d, y) ? "Yesterday" : d.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" });
};
const Avatar = ({ name, email, size = 32 }: { name: string; email: string; size?: number }) => (
  <span aria-hidden className="grid shrink-0 place-items-center rounded-full font-bold text-white" style={{ width: size, height: size, fontSize: size * 0.42, background: `linear-gradient(135deg, hsl(${hue(email)} 70% 52%), hsl(${(hue(email) + 40) % 360} 70% 40%))` }}>{initial(name || email)}</span>
);

/** Stand-alone page: only the chat. No site menu or footer. Always dark. */
export default function ChatRoom({ slug: rawSlug }: { slug: string }) {
  const slug = rawSlug.toLowerCase();
  const saved = loadSession(slug);
  const me = loadMe(slug);
  const [remembered, setRemembered] = useState(!!me.email);
  const [mode, setMode] = useState<"create" | "signin">(me.email ? "signin" : "create");
  const [email, setEmail] = useState(saved.email || me.email || "");
  const [name, setName] = useState(saved.name || me.name || "");
  const [password, setPassword] = useState("");
  const [chatPassword, setChatPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [creds, setCreds] = useState<ChatCreds | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [text, setText] = useState("");
  const lastId = useRef(0);
  const listRef = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  const enter = useCallback(async (c: ChatCreds) => {
    setBusy(true); setError("");
    const r = await openChat(c);
    setBusy(false);
    if (r.status !== "ok") { setError(r.status === "error" ? statusText("") : statusText(r.status)); forgetSession(slug); return false; }
    keepSession(c); keepMe(slug, c.email, c.name); setRemembered(true);
    lastId.current = 0; setMessages([]); setTitle(r.title || slug); setCreds(c);
    return true;
  }, [slug]);

  // Same tab, after a refresh: go straight back in.
  useEffect(() => { if (saved.password && saved.email) enter({ slug, password: saved.password, email: saved.email, name: saved.name || me.name || "" }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  useEffect(() => {
    if (!creds) return;
    let stop = false;
    const tick = async () => {
      if (document.visibilityState === "hidden") return; // time spent only counts while the chat is on screen
      const r = await fetchMessages(creds, lastId.current);
      if (stop) return;
      if (r.status === "ok" && r.messages?.length) {
        lastId.current = r.messages[r.messages.length - 1].id;
        setMessages((m) => [...m, ...r.messages!]);
      } else if (r.status && !["ok", "error"].includes(r.status)) { setError(statusText(r.status)); setCreds(null); forgetSession(slug); }
    };
    tick(); const t = setInterval(tick, 3000);
    const onVisible = () => { if (document.visibilityState === "visible") tick(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { stop = true; clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [creds, slug]);

  useEffect(() => { const el = listRef.current; if (el && stick.current) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [messages.length]);
  const onScroll = () => { const el = listRef.current; if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140; };

  const submitGate = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    if (mode === "create") {
      setBusy(true);
      const s = await joinChat({ slug, chatPassword, email: email.trim(), name: name.trim(), ownPassword: password });
      setBusy(false);
      if (s === "already_joined") { setMode("signin"); setError(statusText(s)); return; }
      if (s !== "ok") { setError(s === "error" ? statusText("") : statusText(s)); return; }
      await enter({ slug, password, email: email.trim(), name: name.trim() });
    } else {
      await enter({ slug, password, email: email.trim(), name: name.trim() || email.trim().split("@")[0] });
    }
  };
  const send = async () => {
    if (!creds || !text.trim()) return;
    const body = text; setText("");
    const s = await sendMessage(creds, body);
    if (s !== "ok") { setError(statusText(s)); setText(body); return; }
    setError(""); stick.current = true;
    const r = await fetchMessages(creds, lastId.current);
    if (r.status === "ok" && r.messages?.length) { lastId.current = r.messages[r.messages.length - 1].id; setMessages((m) => [...m, ...r.messages!]); }
  };

  const people = useMemo(() => { const m = new Map<string, string>(); for (const x of messages) m.set(x.email, x.name); if (creds) m.set(creds.email.toLowerCase(), creds.name || creds.email); return [...m.entries()]; }, [messages, creds]);

  if (!creds) return (
    <div className="chat-aurora dark fixed inset-0 z-[300] overflow-y-auto text-foreground">
      <div className="flex min-h-full items-center justify-center p-4">
        <form onSubmit={submitGate} className="chat-glass chat-pop w-full max-w-md space-y-5 rounded-3xl p-7">
          <div className="text-center">
            <div className="mx-auto mb-4 grid h-16 w-16 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-600/30"><MessageCircle className="h-7 w-7" /></div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">{slug}</h1>
            <p className="mt-1 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Lock className="h-3 w-3" /> Private chat · only people with the password can enter</p>
          </div>

          {!remembered && (
            <div role="tablist" className="grid grid-cols-2 gap-1 rounded-xl bg-white/5 p-1 text-sm font-semibold">
              <button type="button" role="tab" aria-selected={mode === "create"} onClick={() => { setMode("create"); setError(""); }} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${mode === "create" ? "bg-white/12 text-white shadow" : "text-muted-foreground hover:text-white"}`}><UserPlus className="h-4 w-4" /> Create login</button>
              <button type="button" role="tab" aria-selected={mode === "signin"} onClick={() => { setMode("signin"); setError(""); }} className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition ${mode === "signin" ? "bg-white/12 text-white shadow" : "text-muted-foreground hover:text-white"}`}><LogIn className="h-4 w-4" /> Sign in</button>
            </div>)}

          {remembered ? (
            <div className="flex items-center gap-3 rounded-2xl bg-white/5 p-3"><Avatar name={name} email={email} size={44} />
              <div className="min-w-0"><p className="truncate font-semibold">Welcome back{name ? `, ${name}` : ""}</p><p className="truncate text-xs text-muted-foreground">{email}</p></div></div>
          ) : (<>
            {mode === "create" && <div><label htmlFor="cr-name" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Your name</label><Input id="cr-name" required maxLength={40} autoComplete="name" placeholder="e.g. Priya" value={name} onChange={(e) => setName(e.target.value)} className="h-11 border-white/10 bg-white/5" /></div>}
            <div><label htmlFor="cr-email" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Your email</label><Input id="cr-email" type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} className="h-11 border-white/10 bg-white/5" /></div>
          </>)}

          {mode === "create" && !remembered && (
            <div>
              <label htmlFor="cr-chatpw" className="mb-1.5 block text-xs font-semibold text-muted-foreground">Chat password <span className="font-normal">— given to you by the person who sent the link</span></label>
              <Input id="cr-chatpw" type="password" required autoComplete="off" placeholder="Chat password" value={chatPassword} onChange={(e) => setChatPassword(e.target.value)} className="h-11 border-white/10 bg-white/5" />
            </div>)}

          <div>
          <label htmlFor="cr-pw" className="mb-1.5 block text-xs font-semibold text-muted-foreground">{mode === "create" && !remembered ? <>Create your own password <span className="font-normal">— you will use this every time you come back</span></> : "Your password"}</label>
          <div className="relative">
            <Input id="cr-pw" type={showPw ? "text" : "password"} required minLength={mode === "create" ? 6 : undefined} autoFocus={remembered} autoComplete={mode === "create" ? "new-password" : "current-password"}
              placeholder={mode === "create" && !remembered ? "6 or more characters" : "Your password"} value={password} onChange={(e) => setPassword(e.target.value)} className="h-11 border-white/10 bg-white/5 pr-11" />
            <button type="button" aria-label={showPw ? "Hide password" : "Show password"} onClick={() => setShowPw((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-white">{showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
          </div></div>

          {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300">{error}</p>}
          <Button type="submit" disabled={busy} className="h-11 w-full gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 text-white hover:opacity-95">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />} {mode === "create" && !remembered ? "Create login & enter chat" : "Open chat"}
          </Button>
          {remembered && <button type="button" className="block w-full text-center text-xs text-muted-foreground underline hover:text-white" onClick={() => { forgetMe(slug); setRemembered(false); setMode("signin"); setEmail(""); setName(""); setPassword(""); setError(""); }}>Not {name || email}? Use a different email</button>}
        </form>
      </div>
    </div>
  );

  let lastDay = "", lastWho = "";
  return (
    <div className="chat-aurora dark fixed inset-0 z-[300] text-foreground">
      <div className="mx-auto flex h-full max-w-3xl flex-col sm:py-4">
        <div className="chat-glass flex min-h-0 flex-1 flex-col overflow-hidden sm:rounded-3xl">
          <header className="flex items-center gap-3 border-b border-white/8 px-4 py-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white"><MessageCircle className="h-5 w-5" /></div>
            <div className="min-w-0 flex-1"><h1 className="truncate font-display text-base font-bold leading-tight">{title}</h1>
              <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400" /> <Users className="h-3 w-3" /> {people.length} {people.length === 1 ? "person" : "people"} · you are {creds.name || creds.email}</p></div>
            <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-white" onClick={() => { forgetSession(slug); setCreds(null); setPassword(""); }}><LogOut className="h-4 w-4" /> Leave</Button>
          </header>

          <div ref={listRef} onScroll={onScroll} className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-4" aria-live="polite">
            {!messages.length && <div className="grid h-full place-items-center text-center"><div><div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-white/5"><MessageCircle className="h-6 w-6 text-violet-300" /></div><p className="font-semibold">Say hello 👋</p><p className="text-sm text-muted-foreground">Messages here are visible only to people with this chat's login.</p></div></div>}
            {messages.map((m) => {
              const mine = m.email === creds.email.toLowerCase();
              const d = dayLabel(m.at); const newDay = d !== lastDay; const newWho = newDay || m.email !== lastWho;
              lastDay = d; lastWho = m.email;
              return (
                <div key={m.id}>
                  {newDay && <p className="my-3 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"><span className="rounded-full bg-white/5 px-3 py-1">{d}</span></p>}
                  <div className={`chat-pop flex items-end gap-2 ${mine ? "justify-end" : "justify-start"} ${newWho ? "mt-3" : "mt-0.5"}`}>
                    {!mine && (newWho ? <Avatar name={m.name} email={m.email} /> : <span className="w-8 shrink-0" />)}
                    <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-sm ${mine ? "chat-bubble-me rounded-br-md" : "chat-bubble-them rounded-bl-md"}`}>
                      {!mine && newWho && <p className="mb-0.5 text-[11px] font-semibold" style={{ color: `hsl(${hue(m.email)} 80% 72%)` }}>{m.name}</p>}
                      <p className="whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>
                      <p className={`mt-0.5 text-right text-[10px] ${mine ? "text-white/70" : "text-muted-foreground"}`}>{clock(m.at)}</p>
                    </div>
                  </div>
                </div>);
            })}
          </div>

          {error && <p role="alert" className="mx-4 mb-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-sm text-red-300">{error}</p>}
          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex items-end gap-2 border-t border-white/8 p-3">
            <textarea rows={1} value={text} maxLength={2000} onChange={(e) => { setText(e.target.value); e.target.style.height = "auto"; e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`; }} placeholder="Write a message…" aria-label="Message"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              className="max-h-36 min-h-11 flex-1 resize-none rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm outline-none placeholder:text-muted-foreground focus:border-violet-400/60" />
            <button type="submit" aria-label="Send" disabled={!text.trim()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-600/30 transition hover:scale-105 disabled:opacity-40 disabled:hover:scale-100"><Send className="h-4 w-4" /></button>
          </form>
        </div>
      </div>
    </div>
  );
}
