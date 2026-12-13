import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, Bell, KeyRound, Pencil, Pin, PinOff, Search, Home, Plus, Settings2, ChevronDown, BellOff, CornerUpLeft, Download, Eye, EyeOff, FileText, Loader2, Lock, MessageCircle, Paperclip, Send, ShieldCheck, Smile, Trash2, UserPlus, LogIn, LogOut, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import EmojiPicker, { QUICK_REACTIONS } from "@/components/chat/EmojiPicker";
import GifPicker from "@/components/chat/GifPicker";
import { ManagePeopleDialog, NewChannelDialog } from "@/components/chat/ChatTools";
import { ChatImage, PdfCard, RichText } from "@/components/chat/Attachment";
import {
  MAX_ATTACHMENTS, editMessage, isIdleTooLong, pinMessage, ownerInfo, useChatOptions, deleteMessage, exportText, fetchMessages, fetchPeople, lastSeenText, type RosterPerson, getFile, joinChat, mergeMessages, openChat, prepareFile, reactTo, sendMessage, sendTyping, statusText, uploadFile,
  type ChatCreds, type ChatMessage, type ChatPerson, type PreparedFile,
} from "@/lib/privateChat";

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
  const sinceRef = useRef<string | null>(null);
  const firstLoad = useRef(true);
  const lastTyping = useRef(0);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const opts = useChatOptions();
  const [lockedNote, setLockedNote] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const lastActive = useRef(Date.now());
  const [dialog, setDialog] = useState<"new" | "manage" | null>(null);
  const [isOwner, setIsOwner] = useState(false);
  const [online, setOnline] = useState<ChatPerson[]>([]);
  const [roster, setRoster] = useState<RosterPerson[]>([]);
  const [typing, setTyping] = useState<string[]>([]);
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [pending, setPending] = useState<PreparedFile[]>([]);
  const [panel, setPanel] = useState<"emoji" | "gif" | "people" | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const [unseen, setUnseen] = useState(0);
  const [drag, setDrag] = useState(false);
  const [sending, setSending] = useState(false);
  const [sound, setSound] = useState(() => { try { return localStorage.getItem("chat-sound") !== "0"; } catch { return true; } });

  const enter = useCallback(async (c: ChatCreds) => {
    setBusy(true); setError("");
    const r = await openChat(c);
    setBusy(false);
    if (r.status !== "ok") { setError(r.status === "error" ? statusText("") : statusText(r.status)); forgetSession(slug); return false; }
    keepSession(c); keepMe(slug, c.email, c.name); setRemembered(true); setLockedNote(false);
    lastId.current = 0; setMessages([]); setTitle(r.title || slug); setCreds(c);
    return true;
  }, [slug]);

  // Same tab, after a refresh: go straight back in.
  useEffect(() => { if (saved.password && saved.email) enter({ slug, password: saved.password, email: saved.email, name: saved.name || me.name || "" }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const lock = useCallback(() => {
    forgetSession(slug); setCreds(null); setMessages([]); setPending([]); setText(""); setReplyTo(null); setEditing(null); setPanel(null); setDialog(null);
    setPassword(""); setError(""); setSearchOpen(false); setQuery(""); setLockedNote(true); lastId.current = 0;
  }, [slug]);
  const lockRef = useRef(lock); lockRef.current = lock;
  useEffect(() => {
    if (!creds) return;
    lastActive.current = Date.now();
    const bump = () => { lastActive.current = Date.now(); };
    const evs = ["pointerdown", "keydown", "mousemove", "touchstart", "wheel", "scroll"];
    evs.forEach((e) => window.addEventListener(e, bump, { passive: true, capture: true }));
    const check = () => { const o = optsRef.current; if (o.auto_lock && isIdleTooLong(lastActive.current, Date.now(), o.lock_minutes)) lockRef.current(); };
    const t = setInterval(check, 5000);
    const onVis = () => { if (document.visibilityState === "visible") check(); };
    document.addEventListener("visibilitychange", onVis);
    return () => { evs.forEach((e) => window.removeEventListener(e, bump, { capture: true } as EventListenerOptions)); clearInterval(t); document.removeEventListener("visibilitychange", onVis); };
  }, [creds]);
  useEffect(() => { if (creds) ownerInfo(creds).then((o) => setIsOwner(!!o.owner)); }, [creds]);

  const beep = useCallback(() => {
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext; const c = new AC(); const o = c.createOscillator(), g = c.createGain();
      o.connect(g); g.connect(c.destination); o.frequency.value = 880; g.gain.setValueAtTime(0.0001, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, c.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.25);
      o.start(); o.stop(c.currentTime + 0.26); setTimeout(() => c.close(), 400);
    } catch { /* sound unavailable */ }
  }, []);
  const soundRef = useRef(sound); soundRef.current = sound;
  const optsRef = useRef(opts); optsRef.current = opts;

  const poll = useCallback(async (force = false) => {
    if (!creds) return;
    if (!force && document.visibilityState === "hidden") return; // time spent only counts while the chat is on screen
    const r = await fetchMessages(creds, lastId.current, sinceRef.current);
    if (r.status === "ok") {
      if (r.now) sinceRef.current = r.now;
      setOnline(r.online || []); setTyping(r.typing || []);
      const fresh = r.messages || [];
      if (fresh.length || r.changed?.length) {
        if (fresh.length) {
          lastId.current = fresh[fresh.length - 1].id;
          const theirs = fresh.filter((m) => m.email !== creds.email.toLowerCase()).length;
          if (!firstLoad.current && theirs) { if (soundRef.current && optsRef.current.sound) beep(); if (!stick.current) setUnseen((n) => n + theirs); }
        }
        setMessages((m) => mergeMessages(m, fresh, r.changed));
      }
      firstLoad.current = false;
    } else if (r.status && r.status !== "error") { setError(statusText(r.status)); setCreds(null); forgetSession(slug); }
  }, [creds, slug, beep]);

  useEffect(() => {
    if (!creds) return;
    sinceRef.current = null; firstLoad.current = true;
    poll(); const t = setInterval(poll, 3000);
    const onVisible = () => { if (document.visibilityState === "visible") poll(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onVisible); };
  }, [creds, poll]);

  useEffect(() => { const el = listRef.current; if (el && stick.current) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); }, [messages.length, pending.length]);
  const onScroll = () => { const el = listRef.current; if (!el) return; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140; if (stick.current) setUnseen(0); };
  const toBottom = () => { const el = listRef.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }); stick.current = true; setUnseen(0); };
  useEffect(() => {
    if (!creds || panel !== "people") return;
    let stop = false;
    const run = async () => { const r = await fetchPeople(creds); if (!stop && r.status === "ok") setRoster(r.people || []); };
    ownerInfo(creds).then((o) => { if (!stop) setIsOwner(!!o.owner); });
    run(); const t = setInterval(run, 5000);
    return () => { stop = true; clearInterval(t); };
  }, [creds, panel]);
  useEffect(() => { try { localStorage.setItem("chat-sound", sound ? "1" : "0"); } catch { /* ignore */ } }, [sound]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") { setPanel(null); setActive(null); setReplyTo(null); } }; window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);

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
  const load = useCallback((id: string) => getFile(creds as ChatCreds, id), [creds]);
  const addFiles = async (files: File[]) => {
    setError("");
    for (const f of files) {
      if (pending.length + 1 > MAX_ATTACHMENTS) { setError(`You can attach up to ${MAX_ATTACHMENTS} files at a time.`); break; }
      try { const pf = await prepareFile(f); setPending((p) => (p.length < MAX_ATTACHMENTS ? [...p, pf] : p)); }
      catch (e) { setError((e as Error).message || "That file could not be added."); }
    }
  };
  const onPaste = (e: React.ClipboardEvent) => {
    const imgs = Array.from(e.clipboardData?.items || []).filter((i) => i.kind === "file" && i.type.startsWith("image/")).map((i) => i.getAsFile()).filter(Boolean) as File[];
    if (imgs.length && opts.paste && (opts.photos || opts.gifs)) { e.preventDefault(); addFiles(imgs); }
  };
  const onDrop = (e: React.DragEvent) => { e.preventDefault(); setDrag(false); const fs = Array.from(e.dataTransfer?.files || []); if (fs.length && opts.paste) addFiles(fs); };
  const resize = () => { const t = taRef.current; if (t) { t.style.height = "auto"; t.style.height = `${Math.min(t.scrollHeight, 140)}px`; } };
  const onType = (v: string) => { setText(v); resize(); if (creds && opts.typing && Date.now() - lastTyping.current > 3000) { lastTyping.current = Date.now(); sendTyping(creds); } };
  const insertEmoji = (e: string) => { const t = taRef.current; const a = t?.selectionStart ?? text.length, b = t?.selectionEnd ?? text.length; setText((x) => (x.slice(0, a) + e + x.slice(b)).slice(0, 2000)); requestAnimationFrame(() => { t?.focus(); t?.setSelectionRange(a + e.length, a + e.length); }); };

  const send = async () => {
    if (!creds || sending) return;
    const caption = text.trim();
    if (editing) {
      if (!caption) return;
      setSending(true); setError("");
      const st = await editMessage(creds, editing.id, caption);
      if (st !== "ok") setError(statusText(st)); else { setEditing(null); setText(""); requestAnimationFrame(resize); }
      setSending(false); await poll(true); return;
    }
    if (!pending.length && !caption) return;
    setSending(true); setError(""); setPanel(null);
    const reply = replyTo?.id ?? null;
    let left = [...pending];
    try {
      if (left.length) {
        for (let i = 0; i < pending.length; i++) {
          const f = left[0];
          const up = await uploadFile(creds, f);
          if (up.status !== "ok" || !up.file_id) throw new Error(statusText(up.status));
          const st = await sendMessage(creds, i === 0 ? caption : "", { kind: f.mime === "application/pdf" ? "file" : "image", attachment: { file_id: up.file_id }, replyTo: i === 0 ? reply : null });
          if (st !== "ok") throw new Error(statusText(st));
          left = left.slice(1); setPending(left);
        }
      } else {
        const st = await sendMessage(creds, caption, { replyTo: reply });
        if (st !== "ok") throw new Error(statusText(st));
      }
      setText(""); setReplyTo(null); requestAnimationFrame(resize);
    } catch (e) { setError((e as Error).message || statusText("")); }
    setSending(false); stick.current = true; await poll(true);
  };
  const sendGif = async (url: string, title: string) => {
    if (!creds) return; setPanel(null);
    const st = await sendMessage(creds, "", { kind: "gif", attachment: { url }, replyTo: replyTo?.id ?? null });
    if (st !== "ok") { setError(statusText(st)); return; }
    setReplyTo(null); stick.current = true; await poll(true);
  };
  const react = async (m: ChatMessage, e: string) => { if (!creds) return; setActive(null); const st = await reactTo(creds, m.id, e); if (st !== "ok") setError(statusText(st)); await poll(true); };
  const remove = async (m: ChatMessage) => { if (!creds) return; setActive(null); const st = await deleteMessage(creds, m.id); if (st !== "ok") setError(statusText(st)); await poll(true); };
  const pin = async (m: ChatMessage, on: boolean) => { if (!creds) return; setActive(null); const st = await pinMessage(creds, m.id, on); if (st !== "ok") setError(statusText(st)); await poll(true); };
  const saveChat = () => {
    const url = URL.createObjectURL(new Blob([exportText(title, messages)], { type: "text/plain" }));
    const a = document.createElement("a"); a.href = url; a.download = `${slug}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  if (!creds) return (
    <div className="chat-aurora dark fixed inset-0 z-[300] overflow-y-auto text-foreground">
      <div className="flex min-h-full items-center justify-center p-4">
        {opts.home_button && <a href="/c" className="absolute left-4 top-4 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-2 text-sm font-semibold text-white backdrop-blur hover:bg-white/20"><Home className="h-4 w-4" /> Home</a>}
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

          {lockedNote && <p className="flex items-start gap-2 rounded-xl border border-amber-400/30 bg-amber-400/10 p-3 text-sm text-amber-200"><KeyRound className="mt-0.5 h-4 w-4 shrink-0" /> The chat locked itself because it was idle. Enter your password to open it again.</p>}
          {opts.auto_lock && (mode === "create" && !remembered) && <p className="flex items-start gap-2 rounded-xl bg-white/5 p-3 text-xs text-muted-foreground"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" /> For your safety this chat locks itself after <b className="text-white">{opts.lock_minutes} minute{opts.lock_minutes === 1 ? "" : "s"}</b> without activity. You will type your password again to open it, so remember it.</p>}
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
  const myEmail = creds.email.toLowerCase();
  const byId = new Map(messages.map((m) => [m.id, m] as const));
  const snippet = (m?: ChatMessage) => (!m ? "Original message" : m.deleted ? "Deleted message" : m.kind === "image" ? "📷 Photo" : m.kind === "file" ? `📄 ${m.attachment?.name || "PDF"}` : m.kind === "gif" ? "GIF" : m.body.slice(0, 80));
  const q = query.trim().toLowerCase();
  const shown = q ? messages.filter((m) => !m.deleted && (m.body.toLowerCase().includes(q) || m.name.toLowerCase().includes(q) || (m.attachment?.name || "").toLowerCase().includes(q))) : messages;
  const pinnedMsg = messages.find((m) => m.pinned && !m.deleted);
  const someoneTyping = opts.typing && typing.length ? (typing.length === 1 ? `${typing[0]} is typing…` : `${typing.slice(0, 2).join(" and ")} are typing…`) : "";
  return (
    <div className="chat-aurora dark fixed inset-0 z-[300] text-foreground" onDragOver={(e) => { e.preventDefault(); if (opts.paste) setDrag(true); }} onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }} onDrop={onDrop}>
      <div className="mx-auto flex h-full max-w-3xl flex-col sm:py-4">
        <div className="chat-glass relative flex min-h-0 flex-1 flex-col overflow-hidden sm:rounded-3xl">
          <header className="flex items-center gap-3 border-b border-white/8 px-4 py-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white"><MessageCircle className="h-5 w-5" /></div>
            <button type="button" disabled={!opts.people} onClick={() => setPanel(panel === "people" ? null : "people")} aria-expanded={panel === "people"} aria-label="Show people in this chat" className="min-w-0 flex-1 rounded-lg text-left transition hover:bg-white/5">
              <h1 className="flex items-center gap-1.5 truncate font-display text-base font-bold leading-tight"><span className="truncate">{title}</span><ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition ${panel === "people" ? "rotate-180" : ""}`} /></h1>
              <p className="flex items-center gap-1.5 truncate text-xs text-muted-foreground"><span className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full bg-emerald-400" /> {online.length || 1} online{opts.people ? " · tap to see everyone" : ""}</p>
            </button>
            {opts.search && <button type="button" onClick={() => { setSearchOpen((v) => !v); setQuery(""); }} aria-label="Search in chat" title="Search" aria-pressed={searchOpen} className={`rounded-lg p-2 hover:bg-white/10 hover:text-white ${searchOpen ? "bg-white/10 text-white" : "text-muted-foreground"}`}><Search className="h-4 w-4" /></button>}
            {opts.auto_lock && <button type="button" onClick={lock} aria-label="Lock chat now" title="Lock now" className="rounded-lg p-2 text-muted-foreground hover:bg-white/10 hover:text-white"><Lock className="h-4 w-4" /></button>}
            {opts.home_button && <a href="/c" aria-label="Chat home" title="Chat home" className="rounded-lg p-2 text-muted-foreground hover:bg-white/10 hover:text-white"><Home className="h-4 w-4" /></a>}
            {opts.create_channels && <button type="button" onClick={() => setDialog("new")} aria-label="Create a new channel" title="New channel" className="rounded-lg p-2 text-muted-foreground hover:bg-white/10 hover:text-white"><Plus className="h-4 w-4" /></button>}
            {opts.sound && <button type="button" onClick={() => setSound((v) => !v)} aria-label={sound ? "Mute message sound" : "Turn on message sound"} title={sound ? "Sound on" : "Sound off"} className="rounded-lg p-2 text-muted-foreground hover:bg-white/10 hover:text-white">{sound ? <Bell className="h-4 w-4" /> : <BellOff className="h-4 w-4" />}</button>}
            {opts.save_chat && <button type="button" onClick={saveChat} aria-label="Save chat as a text file" title="Save chat" className="rounded-lg p-2 text-muted-foreground hover:bg-white/10 hover:text-white"><Download className="h-4 w-4" /></button>}
            <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-white" onClick={() => { forgetSession(slug); setCreds(null); setPassword(""); }}><LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Leave</span></Button>
          </header>
          {searchOpen && opts.search && <div className="flex items-center gap-2 border-b border-white/8 px-4 py-2"><Search className="h-4 w-4 shrink-0 text-muted-foreground" /><input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search messages, names, files…" aria-label="Search messages" className="h-8 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" /><span className="text-xs text-muted-foreground">{query.trim() ? `${shown.length} found` : ""}</span><button type="button" aria-label="Close search" onClick={() => { setSearchOpen(false); setQuery(""); }}><X className="h-4 w-4" /></button></div>}
          {pinnedMsg && opts.pins && <div className="flex items-center gap-2 border-b border-white/8 bg-amber-400/[0.07] px-4 py-1.5 text-xs"><Pin className="h-3.5 w-3.5 shrink-0 text-amber-300" /><button type="button" className="min-w-0 flex-1 truncate text-left" onClick={() => document.getElementById(`msg-${pinnedMsg.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}><b>{pinnedMsg.name}:</b> {snippet(pinnedMsg)}</button>{isOwner && <button type="button" aria-label="Unpin" onClick={() => pin(pinnedMsg, false)}><PinOff className="h-3.5 w-3.5" /></button>}</div>}
          {panel === "people" && opts.people && <div className="absolute left-3 right-3 top-16 z-20 max-h-[60vh] overflow-y-auto rounded-2xl border border-white/10 bg-[hsl(232_28%_12%)] p-3 shadow-2xl sm:right-auto sm:w-80" role="dialog" aria-label="People in this chat">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">People in {title}</p>
            <ul className="space-y-2">{(roster.length ? roster : [{ email: myEmail, name: creds.name || creds.email, last_seen: null, online: true }]).map((p) => (
              <li key={p.email} className="flex items-center gap-2.5 text-sm"><span className="relative"><Avatar name={p.name} email={p.email} size={32} /><span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-[hsl(232_28%_12%)] ${p.online ? "bg-emerald-400" : "bg-zinc-500"}`} /></span>
                <span className="min-w-0 flex-1"><b className="block truncate">{p.name}{p.email === myEmail ? " (you)" : ""}</b>
                  <span className={`block truncate text-xs ${p.online ? "text-emerald-400" : "text-muted-foreground"}`}>{p.email === myEmail ? "Online" : lastSeenText(p.last_seen, p.online)}</span></span></li>))}</ul>
            {isOwner && opts.manage_people && <button type="button" onClick={() => { setPanel(null); setDialog("manage"); }} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-white/8 py-2 text-sm font-semibold hover:bg-white/15"><Settings2 className="h-4 w-4" /> Add or remove people</button>}</div>}

          <div ref={listRef} onScroll={onScroll} className="min-h-0 flex-1 space-y-1 overflow-y-auto px-4 py-4" aria-live="polite" onClick={() => { setActive(null); if (panel === "people") setPanel(null); }}>
            {!messages.length && <div className="grid h-full place-items-center text-center"><div><div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-white/5"><MessageCircle className="h-6 w-6 text-violet-300" /></div><p className="font-semibold">No messages yet</p><p className="text-sm text-muted-foreground">Say hello, send a photo, a PDF, a GIF or an emoji 👋</p></div></div>}
            {q && !shown.length && <p className="py-10 text-center text-sm text-muted-foreground">No messages match “{query}”.</p>}
            {shown.map((m) => {
              const mine = m.email === myEmail;
              const d = dayLabel(m.at); const newDay = d !== lastDay; const newWho = newDay || m.email !== lastWho;
              lastDay = d; lastWho = m.email;
              const reacts = Object.entries(m.reactions || {}).filter(([, v]) => v.length);
              const rq = m.reply_to ? byId.get(m.reply_to) : undefined;
              return (
                <div key={m.id} id={`msg-${m.id}`}>
                  {newDay && <p className="my-3 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"><span className="rounded-full bg-white/5 px-3 py-1">{d}</span></p>}
                  <div className={`chat-pop group relative flex items-end gap-2 ${mine ? "justify-end" : "justify-start"} ${newWho ? "mt-3" : "mt-0.5"}`}>
                    {!mine && (newWho ? <Avatar name={m.name} email={m.email} /> : <span className="w-8 shrink-0" />)}
                    <div className={`relative max-w-[80%] ${mine ? "items-end" : "items-start"} flex flex-col`}>
                      {!m.deleted && (opts.reactions || opts.replies || (isOwner && opts.pins) || (mine && (opts.delete || opts.edit))) && (
                        <div className={`absolute -top-9 z-10 ${mine ? "right-0" : "left-0"} ${active === m.id ? "flex" : "hidden group-hover:flex"} items-center gap-0.5 rounded-full border border-white/10 bg-[hsl(232_28%_14%)] px-1.5 py-1 shadow-xl`} onClick={(e) => e.stopPropagation()}>
                          {opts.reactions && QUICK_REACTIONS.map((e) => <button key={e} type="button" onClick={() => react(m, e)} className="rounded-full px-1 text-base transition hover:scale-125" aria-label={`React ${e}`}>{e}</button>)}
                          {opts.replies && <button type="button" onClick={() => { setReplyTo(m); setActive(null); taRef.current?.focus(); }} className="rounded-full p-1.5 text-muted-foreground hover:bg-white/10 hover:text-white" aria-label="Reply"><CornerUpLeft className="h-3.5 w-3.5" /></button>}
                          {isOwner && opts.pins && <button type="button" onClick={() => pin(m, !m.pinned)} className="rounded-full p-1.5 text-muted-foreground hover:bg-white/10 hover:text-white" aria-label={m.pinned ? "Unpin message" : "Pin message"}>{m.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}</button>}
                          {mine && opts.edit && (m.kind || "text") === "text" && <button type="button" onClick={() => { setEditing(m); setReplyTo(null); setPending([]); setText(m.body); setActive(null); requestAnimationFrame(() => { taRef.current?.focus(); resize(); }); }} className="rounded-full p-1.5 text-muted-foreground hover:bg-white/10 hover:text-white" aria-label="Edit message"><Pencil className="h-3.5 w-3.5" /></button>}
                          {mine && opts.delete && <button type="button" onClick={() => remove(m)} className="rounded-full p-1.5 text-red-300 hover:bg-red-500/15" aria-label="Delete message"><Trash2 className="h-3.5 w-3.5" /></button>}
                        </div>)}
                      <div onClick={(e) => { e.stopPropagation(); setActive(active === m.id ? null : m.id); }}
                        className={`rounded-2xl text-sm ${m.kind === "gif" || m.kind === "image" ? "p-1.5" : "px-3.5 py-2"} ${mine ? "chat-bubble-me rounded-br-md" : "chat-bubble-them rounded-bl-md"}`}>
                        {!mine && newWho && <p className="mb-0.5 px-1 text-[11px] font-semibold" style={{ color: `hsl(${hue(m.email)} 80% 72%)` }}>{m.name}</p>}
                        {m.reply_to && !m.deleted && <div className="mb-1.5 rounded-lg border-l-2 border-white/50 bg-black/20 px-2 py-1 text-[11px]"><b className="block">{rq ? (rq.email === myEmail ? "You" : rq.name) : "Message"}</b><span className="line-clamp-2 opacity-80">{snippet(rq)}</span></div>}
                        {m.deleted ? <p className="italic opacity-70">This message was deleted</p> : <>
                          {m.kind === "image" && m.attachment && <ChatImage att={m.attachment} load={load} />}
                          {m.kind === "file" && m.attachment && <PdfCard att={m.attachment} load={load} />}
                          {m.kind === "gif" && m.attachment?.url && <img src={m.attachment.url} alt="GIF" loading="lazy" className="max-h-64 max-w-full rounded-xl" />}
                          {m.body && <p className={`whitespace-pre-wrap break-words leading-relaxed ${m.kind !== "text" ? "px-2 pb-0.5 pt-1.5" : ""}`}><RichText text={m.body} me={creds.name} mentions={opts.mentions} /></p>}
                        </>}
                        <p className={`mt-0.5 text-right text-[10px] ${m.kind !== "text" && !m.deleted ? "px-2" : ""} ${mine ? "text-white/70" : "text-muted-foreground"}`}>{m.pinned ? "📌 " : ""}{m.edited && !m.deleted ? "edited · " : ""}{clock(m.at)}</p>
                      </div>
                      {reacts.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{reacts.map(([e, who]) => (
                        <button key={e} type="button" onClick={() => react(m, e)} className={`rounded-full border px-2 py-0.5 text-xs transition hover:scale-105 ${who.includes(myEmail) ? "border-violet-400/70 bg-violet-500/25" : "border-white/10 bg-white/5"}`} aria-label={`${e} ${who.length}`}>{e} {who.length}</button>))}</div>}
                    </div>
                  </div>
                </div>);
            })}
          </div>
          {unseen > 0 && <button type="button" onClick={toBottom} className="absolute bottom-28 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-lg"><ArrowDown className="h-3.5 w-3.5" /> {unseen} new</button>}

          {error && <p role="alert" className="mx-4 mb-2 flex items-start justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-sm text-red-300"><span>{error}</span><button type="button" aria-label="Dismiss" onClick={() => setError("")}><X className="h-4 w-4" /></button></p>}
          <div className="h-5 px-5 text-[11px] italic text-muted-foreground" aria-live="polite">{someoneTyping}</div>

          {editing && <div className="mx-3 flex items-center gap-2 rounded-t-xl border border-b-0 border-white/10 bg-white/5 px-3 py-1.5 text-xs"><Pencil className="h-3.5 w-3.5 shrink-0 text-violet-300" /><div className="min-w-0 flex-1"><b>Editing message</b><p className="truncate opacity-70">{snippet(editing)}</p></div><button type="button" aria-label="Cancel edit" onClick={() => { setEditing(null); setText(""); }}><X className="h-4 w-4" /></button></div>}
          {replyTo && <div className="mx-3 flex items-center gap-2 rounded-t-xl border border-b-0 border-white/10 bg-white/5 px-3 py-1.5 text-xs"><CornerUpLeft className="h-3.5 w-3.5 shrink-0 text-violet-300" /><div className="min-w-0 flex-1"><b>Replying to {replyTo.email === myEmail ? "yourself" : replyTo.name}</b><p className="truncate opacity-70">{snippet(replyTo)}</p></div><button type="button" aria-label="Cancel reply" onClick={() => setReplyTo(null)}><X className="h-4 w-4" /></button></div>}
          {pending.length > 0 && <div className="mx-3 mb-1 flex flex-wrap gap-2 rounded-xl border border-white/10 bg-white/5 p-2">
            {pending.map((f, i) => (
              <div key={i} className="relative">
                {f.previewUrl ? <img src={f.previewUrl} alt={f.name} className="h-16 w-16 rounded-lg object-cover" /> : <div className="flex h-16 w-28 items-center gap-2 rounded-lg bg-black/25 px-2 text-xs"><FileText className="h-5 w-5 shrink-0 text-red-300" /><span className="line-clamp-2 break-all">{f.name}</span></div>}
                <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setPending((p) => p.filter((_, j) => j !== i))} className="absolute -right-1.5 -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-red-500 text-white"><X className="h-3 w-3" /></button>
              </div>))}
          </div>}

          <form onSubmit={(e) => { e.preventDefault(); send(); }} className="relative flex items-end gap-1.5 border-t border-white/8 p-3">
            {panel === "emoji" && <div className="absolute bottom-full left-3 z-20 mb-2"><EmojiPicker onPick={insertEmoji} /></div>}
            {panel === "gif" && <div className="absolute bottom-full left-3 z-20 mb-2"><GifPicker onPick={sendGif} onUpload={() => { setPanel(null); fileRef.current?.click(); }} /></div>}
            <input ref={fileRef} type="file" multiple hidden accept={[opts.photos && "image/jpeg,image/png,image/webp", opts.gifs && "image/gif", opts.pdfs && "application/pdf"].filter(Boolean).join(",")} onChange={(e) => { addFiles(Array.from(e.target.files || [])); e.target.value = ""; }} />
            {(opts.photos || opts.pdfs || opts.gifs) && <button type="button" aria-label="Attach photo or PDF" title="Attach photo or PDF" onClick={() => fileRef.current?.click()} className="grid h-11 w-10 shrink-0 place-items-center rounded-full text-muted-foreground transition hover:bg-white/10 hover:text-white"><Paperclip className="h-5 w-5" /></button>}
            {opts.emoji && <button type="button" aria-label="Emoji" title="Emoji" aria-expanded={panel === "emoji"} onClick={() => setPanel(panel === "emoji" ? null : "emoji")} className={`grid h-11 w-10 shrink-0 place-items-center rounded-full transition hover:bg-white/10 hover:text-white ${panel === "emoji" ? "bg-white/10 text-white" : "text-muted-foreground"}`}><Smile className="h-5 w-5" /></button>}
            {opts.gifs && <button type="button" aria-label="GIF" title="GIF" aria-expanded={panel === "gif"} onClick={() => setPanel(panel === "gif" ? null : "gif")} className={`grid h-11 shrink-0 place-items-center rounded-full px-2 text-[11px] font-extrabold tracking-wide transition hover:bg-white/10 hover:text-white ${panel === "gif" ? "bg-white/10 text-white" : "text-muted-foreground"}`}>GIF</button>}
            <textarea ref={taRef} rows={1} value={text} maxLength={2000} onChange={(e) => onType(e.target.value)} onPaste={onPaste} onFocus={() => setPanel(null)} placeholder={pending.length ? "Add a caption (optional)…" : "Write a message… (you can paste images)"} aria-label="Message"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
              className="max-h-36 min-h-11 flex-1 resize-none rounded-2xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm outline-none placeholder:text-muted-foreground focus:border-violet-400/60" />
            <button type="submit" aria-label="Send" disabled={sending || (!text.trim() && !pending.length)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-600/30 transition hover:scale-105 disabled:opacity-40 disabled:hover:scale-100">{sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}</button>
          </form>
          {dialog === "new" && <NewChannelDialog creds={creds} onClose={() => setDialog(null)} />}
          {dialog === "manage" && <ManagePeopleDialog creds={creds} onClose={() => setDialog(null)} />}
          {drag && <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-violet-400 bg-violet-600/20 backdrop-blur-sm"><p className="rounded-xl bg-black/50 px-4 py-2 font-semibold">Drop photos or PDFs to attach</p></div>}
        </div>
      </div>
    </div>
  );
}
