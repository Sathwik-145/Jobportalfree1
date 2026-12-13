import { useCallback, useEffect, useRef, useState } from "react";
import { Eye, Loader2, MessageSquare, PlusCircle, Radio, UserPlus, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ChatImage, PdfCard, RichText } from "@/components/chat/Attachment";
import { adminGetFile, adminLive, adminWatch, mergeMessages, type ChatMessage, type LiveData, type LiveEvent } from "@/lib/privateChat";

const ago = (iso: string | null, now = Date.now()) => {
  if (!iso) return "never";
  const s = Math.max(0, Math.round((now - +new Date(iso)) / 1000));
  return s < 60 ? `${s}s ago` : s < 3600 ? `${Math.floor(s / 60)}m ago` : s < 86400 ? `${Math.floor(s / 3600)}h ago` : `${Math.floor(s / 86400)}d ago`;
};
const KIND: Record<string, string> = { text: "sent a message", image: "sent a photo", file: "sent a PDF", gif: "sent a GIF" };
function eventText(e: LiveEvent) {
  if (e.type === "created") return <><b>{e.who}</b> created chat <b>{e.slug}</b></>;
  if (e.type === "joined") return <><b>{e.who}</b> joined <b>{e.slug}</b></>;
  return <><b>{e.who}</b> {KIND[e.detail || "text"] || "sent a message"} in <b>{e.slug}</b></>;
}
const EventIcon = ({ t }: { t: string }) => t === "created" ? <PlusCircle className="h-4 w-4 text-violet-500" /> : t === "joined" ? <UserPlus className="h-4 w-4 text-emerald-500" /> : <MessageSquare className="h-4 w-4 text-sky-500" />;
const adminLoad = (id: string) => adminGetFile(id);

/** Read-only live view of one chat. Chat pages tell people that the site admin can monitor chats. */
function WatchDialog({ slug, onClose }: { slug: string; onClose: () => void }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [online, setOnline] = useState<{ email: string; name: string }[]>([]);
  const [error, setError] = useState("");
  const last = useRef(0), since = useRef<string | null>(null), box = useRef<HTMLDivElement>(null), stick = useRef(true);
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const r = await adminWatch(slug, last.current, since.current);
      if (stop) return;
      if (r.status !== "ok") { setError(r.status === "not_found" ? "This chat no longer exists." : "Could not load the chat."); return; }
      setError(""); if (r.now) since.current = r.now; setOnline(r.online || []);
      const fresh = r.messages || [];
      if (fresh.length) last.current = fresh[fresh.length - 1].id;
      if (fresh.length || r.changed?.length) setMessages((m) => mergeMessages(m, fresh, r.changed));
    };
    tick(); const t = setInterval(tick, 3000);
    return () => { stop = true; clearInterval(t); };
  }, [slug]);
  useEffect(() => { const el = box.current; if (el && stick.current) el.scrollTo({ top: el.scrollHeight }); }, [messages.length]);
  const byId = new Map(messages.map((m) => [m.id, m] as const));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="mx-4 flex h-[85vh] max-w-2xl flex-col gap-0 p-0">
        <DialogHeader className="border-b p-4">
          <DialogTitle className="flex items-center gap-2"><span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" /></span> Live · {slug}</DialogTitle>
          <p className="text-xs text-muted-foreground">Read-only. Online now: {online.length ? online.map((p) => p.name).join(", ") : "nobody"}.</p>
        </DialogHeader>
        <div ref={box} onScroll={() => { const el = box.current; if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120; }} className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-muted/30 p-4">
          {error && <p role="alert" className="rounded-lg bg-destructive/10 p-2 text-sm text-destructive">{error}</p>}
          {!messages.length && !error && <p className="py-10 text-center text-sm text-muted-foreground">No messages yet. New ones appear here by themselves.</p>}
          {messages.map((m) => {
            const q = m.reply_to ? byId.get(m.reply_to) : undefined;
            const reacts = Object.entries(m.reactions || {}).filter(([, v]) => v.length);
            return (
              <div key={m.id} className="rounded-xl bg-card p-3 text-sm shadow-sm">
                <p className="mb-1 flex items-baseline justify-between gap-2"><span><b>{m.name}</b> <span className="text-xs text-muted-foreground">{m.email}</span></span><span className="whitespace-nowrap text-[11px] text-muted-foreground">{new Date(m.at).toLocaleString()}</span></p>
                {q && <p className="mb-1 rounded border-l-2 border-primary/50 bg-muted px-2 py-1 text-xs text-muted-foreground">↩ {q.name}: {q.deleted ? "deleted message" : (q.body || q.kind)}</p>}
                {m.deleted ? <p className="italic text-muted-foreground">Deleted by the sender</p> : <>
                  {m.kind === "image" && m.attachment && <ChatImage att={m.attachment} load={adminLoad} />}
                  {m.kind === "file" && m.attachment && <div className="text-foreground"><PdfCard att={m.attachment} load={adminLoad} /></div>}
                  {m.kind === "gif" && m.attachment?.url && <img src={m.attachment.url} alt="GIF" className="max-h-52 rounded-lg" loading="lazy" />}
                  {m.body && <p className="whitespace-pre-wrap break-words"><RichText text={m.body} /></p>}
                </>}
                {reacts.length > 0 && <p className="mt-1 text-xs">{reacts.map(([e, w]) => `${e} ${w.length}`).join("  ")}</p>}
              </div>);
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Who is creating chats, who is online right now, what is happening — refreshes every 4 seconds. */
export default function AdminChatLive() {
  const [data, setData] = useState<LiveData | null>(null);
  const [error, setError] = useState("");
  const [watch, setWatch] = useState<string | null>(null);
  const load = useCallback(async () => { try { setData(await adminLive()); setError(""); } catch (e: any) { setError(e.message); } }, []);
  useEffect(() => { load(); const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 4000); return () => clearInterval(t); }, [load]);
  const onlineNow = data?.chats.reduce((n, c) => n + c.online.length, 0) ?? 0;
  const liveChats = data?.chats.filter((c) => c.online.length) ?? [];
  const msgs24 = data?.chats.reduce((n, c) => n + (c.messages_24h || 0), 0) ?? 0;
  const now = data ? +new Date(data.now) : Date.now();
  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {!data && !error && <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>}
      {data && (<>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {[["Online now", onlineNow, Radio], ["Chats with people in", liveChats.length, Users], ["Messages (24h)", msgs24, MessageSquare], ["Total chats", data.chats.length, Eye]].map(([k, v, I]: any) => (
            <div key={k} className="surface p-4"><I className="mb-2 h-4 w-4 text-primary" /><p className="font-display text-2xl font-extrabold">{v}</p><p className="text-xs text-muted-foreground">{k}</p></div>))}
        </div>

        <section className="surface p-4">
          <h3 className="mb-3 flex items-center gap-2 font-semibold"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" /> Live right now</h3>
          {!liveChats.length ? <p className="text-sm text-muted-foreground">Nobody is in a chat at the moment.</p> : (
            <ul className="space-y-2">{liveChats.map((c) => (
              <li key={c.slug} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-3">
                <div className="min-w-0"><b>{c.slug}</b><p className="text-xs text-muted-foreground">{c.online.map((p) => p.name || p.email).join(", ")}</p></div>
                <Button size="sm" className="gap-1.5" onClick={() => setWatch(c.slug)}><Eye className="h-4 w-4" /> Watch live</Button>
              </li>))}</ul>)}
        </section>

        <div className="grid gap-5 lg:grid-cols-2">
          <section className="surface p-4">
            <h3 className="mb-3 font-semibold">Activity feed</h3>
            {!data.events.length ? <p className="text-sm text-muted-foreground">Nothing has happened yet.</p> : (
              <ul className="max-h-[28rem] space-y-1 overflow-y-auto">{data.events.map((e, i) => (
                <li key={i} className="flex items-start gap-2.5 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/50"><span className="mt-0.5"><EventIcon t={e.type} /></span>
                  <span className="min-w-0 flex-1">{eventText(e)}<span className="block text-[11px] text-muted-foreground">{e.email} · {ago(e.at, now)}</span></span>
                  <button type="button" onClick={() => setWatch(e.slug)} className="shrink-0 text-xs text-primary underline">Watch</button></li>))}</ul>)}
          </section>
          <section className="surface p-4">
            <h3 className="mb-3 font-semibold">All chats</h3>
            <ul className="max-h-[28rem] space-y-1 overflow-y-auto">{data.chats.map((c) => (
              <li key={c.slug} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted/50">
                <span className="min-w-0"><b className="block truncate">{c.slug}</b><span className="text-[11px] text-muted-foreground">Last message {ago(c.last_message_at, now)} · {c.messages_24h} today</span></span>
                <span className="flex shrink-0 items-center gap-2">{c.online.length > 0 && <span className="flex items-center gap-1 text-xs text-emerald-600"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />{c.online.length}</span>}
                  <Button size="sm" variant="outline" className="gap-1" onClick={() => setWatch(c.slug)}><Eye className="h-3.5 w-3.5" /> Watch</Button></span>
              </li>))}</ul>
          </section>
        </div>
      </>)}
      {watch && <WatchDialog slug={watch} onClose={() => setWatch(null)} />}
    </div>
  );
}
