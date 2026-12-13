import { useEffect, useState } from "react";
import { ArrowRight, Lock, MessageCircle, Plus, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFeature } from "@/hooks/useFeature";
import { NewChannelDialog } from "@/components/chat/ChatTools";
import { chatLink, forgetChannel, listMyChannels, shortLinkText, slugFromInput, useChatOptions, type DeviceChannel } from "@/lib/privateChat";

const hue = (s: string) => { let h = 0; for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; };
const unlocked = (slug: string) => { try { return !!JSON.parse(sessionStorage.getItem(`private-chat-${slug}`) || "{}").password; } catch { return false; } };

/** The home page for chat people: their channels on this device, a way to open another one, and New channel. Always dark. */
export default function ChatHome() {
  const feat = useFeature("private-chat");
  const opts = useChatOptions();
  const [channels, setChannels] = useState<DeviceChannel[]>([]);
  const [open, setOpen] = useState("");
  const [dialog, setDialog] = useState(false);
  useEffect(() => { setChannels(listMyChannels()); }, [dialog]);
  const go = (e: React.FormEvent) => { e.preventDefault(); const s = slugFromInput(open); if (s.length >= 3) window.location.assign(`/c/${s}`); };
  const forget = (slug: string) => { if (window.confirm(`Remove “${slug}” from this list? You can still open it with its link.`)) { forgetChannel(slug); setChannels(listMyChannels()); } };
  if (!feat.ready) return null;
  return (
    <div className="chat-aurora dark fixed inset-0 z-[300] overflow-y-auto text-foreground">
      <div className="mx-auto flex min-h-full max-w-2xl flex-col gap-5 p-4 py-8">
        <header className="flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 text-white shadow-lg shadow-violet-600/30"><MessageCircle className="h-6 w-6" /></div>
          <div className="min-w-0 flex-1"><h1 className="font-display text-2xl font-extrabold tracking-tight">Private chat</h1><p className="text-xs text-muted-foreground">Your channels on this device</p></div>
          {opts.create_channels && feat.on && <Button onClick={() => setDialog(true)} className="gap-1.5 bg-gradient-to-r from-violet-600 to-indigo-600 text-white"><Plus className="h-4 w-4" /> New channel</Button>}
        </header>

        {!feat.on ? (
          <div className="chat-glass rounded-3xl p-8 text-center"><Lock className="mx-auto mb-3 h-8 w-8 text-muted-foreground" /><p className="font-semibold">Private chat is not switched on yet</p><p className="mt-1 text-sm text-muted-foreground">Please check back later.</p></div>
        ) : (<>
          <form onSubmit={go} className="chat-glass flex gap-2 rounded-2xl p-3">
            <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={open} onChange={(e) => setOpen(e.target.value)} placeholder="Open a channel: paste its link or name" aria-label="Open a channel" className="h-11 border-white/10 bg-white/5 pl-9" /></div>
            <Button type="submit" disabled={slugFromInput(open).length < 3} className="h-11 gap-1.5">Open <ArrowRight className="h-4 w-4" /></Button>
          </form>

          {channels.length === 0 ? (
            <div className="chat-glass rounded-3xl p-8 text-center"><div className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-white/5"><MessageCircle className="h-6 w-6 text-violet-300" /></div>
              <p className="font-semibold">No channels on this device yet</p><p className="mt-1 text-sm text-muted-foreground">Open a chat link someone sent you, or paste its name above. Channels you join appear here.</p></div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">{channels.map((c) => (
              <li key={c.slug} className="chat-glass chat-pop group relative rounded-2xl p-4 transition hover:-translate-y-0.5">
                <a href={`/c/${c.slug}`} className="flex items-center gap-3">
                  <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-lg font-extrabold text-white" style={{ background: `linear-gradient(135deg, hsl(${hue(c.slug)} 70% 52%), hsl(${(hue(c.slug) + 50) % 360} 70% 38%))` }}>{c.slug[0]?.toUpperCase()}</span>
                  <span className="min-w-0 flex-1"><b className="block truncate text-base">{c.slug}</b><span className="block truncate text-xs text-muted-foreground">You are {c.name || c.email}</span>
                    <span className={`mt-1 inline-flex items-center gap-1 text-[11px] font-semibold ${unlocked(c.slug) ? "text-emerald-400" : "text-muted-foreground"}`}><Lock className="h-3 w-3" /> {unlocked(c.slug) ? "Unlocked" : "Locked — password needed"}</span></span>
                </a>
                <button type="button" onClick={() => forget(c.slug)} aria-label={`Remove ${c.slug} from this list`} className="absolute right-2 top-2 rounded-lg p-1.5 text-muted-foreground opacity-0 transition hover:bg-white/10 hover:text-red-300 focus:opacity-100 group-hover:opacity-100"><Trash2 className="h-4 w-4" /></button>
                <p className="mt-2 truncate font-mono text-[10px] text-muted-foreground">{shortLinkText(chatLink(c.slug))}</p>
              </li>))}</ul>)}
          <p className="text-center text-xs text-muted-foreground">Add people to a channel you made from inside that channel: tap its name, then “Add or remove people”.</p>
        </>)}
        <p className="mt-auto pt-4 text-center text-xs text-muted-foreground"><a href="/" className="underline hover:text-white">Go to the JobPortalFree website</a></p>
      </div>
      {dialog && <NewChannelDialog channels={channels} onClose={() => setDialog(false)} />}
    </div>
  );
}
