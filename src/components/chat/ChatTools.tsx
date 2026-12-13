import { useEffect, useState } from "react";
import { Check, Copy, Loader2, Plus, Trash2, UserPlus, X, KeyRound } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  chatLink, cleanChatName, createChatFrom, isValidChatName, ownerAdd, ownerInfo, ownerRemove, ownerSetPassword, parseEmails, rememberChatLogin, shortLinkText, statusText,
  type ChatCreds, type DeviceChannel, type OwnerInfo,
} from "@/lib/privateChat";

const field = "h-10 border-white/10 bg-white/5";
const Modal = ({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) => (
  <div className="fixed inset-0 z-[350] grid place-items-center bg-black/70 p-4" role="dialog" aria-label={title} onClick={onClose}>
    <div className="chat-glass chat-pop max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl p-5" onClick={(e) => e.stopPropagation()}>
      <div className="mb-4 flex items-center justify-between"><h2 className="font-display text-lg font-bold">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className="rounded-full p-1.5 hover:bg-white/10"><X className="h-4 w-4" /></button></div>
      {children}
    </div>
  </div>
);
const CopyBtn = ({ text, label = "Copy" }: { text: string; label?: string }) => {
  const [ok, setOk] = useState(false);
  return <Button type="button" size="sm" variant="secondary" className="gap-1.5" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* clipboard blocked */ } }}>{ok ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {ok ? "Copied" : label}</Button>;
};

/** Makes a brand-new chat from inside a chat. The creator keeps the same password and becomes its owner. */
export function NewChannelDialog({ creds, channels = [], onClose }: { creds?: ChatCreds; channels?: DeviceChannel[]; onClose: () => void }) {
  const [name, setName] = useState(""), [pw, setPw] = useState(""), [emails, setEmails] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [made, setMade] = useState<string | null>(null);
  const [base, setBase] = useState(channels[0]?.slug || ""), [basePw, setBasePw] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setError("");
    if (!isValidChatName(name)) { setError(statusText("bad_chat_name")); return; }
    const ch = channels.find((x) => x.slug === base);
    const me: ChatCreds | null = creds ?? (ch ? { slug: ch.slug, email: ch.email, name: ch.name, password: basePw } : null);
    if (!me) { setError("Pick which of your channels to sign in with."); return; }
    setBusy(true);
    const r = await createChatFrom(me, name, pw, parseEmails(emails));
    setBusy(false);
    if (r.status !== "ok" || !r.slug) { setError(r.status === "error" ? "Could not create the chat. Run the latest database script and try again." : statusText(r.status)); return; }
    rememberChatLogin({ ...me, slug: r.slug });
    setMade(r.slug);
  };
  const link = made ? chatLink(made) : "";
  return (
    <Modal title={made ? "Channel ready" : "New channel"} onClose={onClose}>
      {made ? (
        <div className="space-y-4 text-sm">
          <p className="text-muted-foreground">Send this link and the chat password to the people you want. They open the link and create their own login.</p>
          <div className="rounded-xl bg-white/5 p-3"><p className="break-all font-mono text-xs">{shortLinkText(link)}</p><p className="mt-2 text-xs"><span className="text-muted-foreground">Chat password:</span> <b>{pw}</b></p></div>
          <div className="flex flex-wrap gap-2"><CopyBtn label="Copy link + password" text={`Join my private chat:\n${link}\nChat password: ${pw}\n\nOpen the link, tap “Create login”, and use the chat password above.`} />
            <Button type="button" size="sm" className="gap-1.5" onClick={() => window.location.assign(`/c/${made}`)}>Open it</Button></div>
          <p className="text-xs text-muted-foreground">You can sign in to it with the same email and password you use here.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          {!creds && (channels.length === 0 ? <p className="rounded-xl bg-white/5 p-3 text-xs text-muted-foreground">Open one of your chats first, so we know who you are. Then you can make new channels from here.</p> : (
            <div className="space-y-2 rounded-xl bg-white/5 p-3">
              <label htmlFor="nc-base" className="block text-xs font-semibold text-muted-foreground">Sign in as</label>
              <select id="nc-base" value={base} onChange={(e) => setBase(e.target.value)} className="h-10 w-full rounded-md border border-white/10 bg-[hsl(232_28%_14%)] px-3 text-sm">{channels.map((c) => <option key={c.slug} value={c.slug}>{c.name || c.email} — {c.slug}</option>)}</select>
              <Input type="password" required value={basePw} onChange={(e) => setBasePw(e.target.value)} placeholder="Your password for that channel" autoComplete="current-password" className={field} aria-label="Your password" />
            </div>))}
          <div><label htmlFor="nc-name" className="mb-1 block text-xs font-semibold text-muted-foreground">Channel name</label>
            <Input id="nc-name" required autoFocus value={name} onChange={(e) => setName(cleanChatName(e.target.value))} placeholder="e.g. friends-group" className={field} maxLength={30} />
            <p className="mt-1 break-all text-[11px] text-muted-foreground">{name ? shortLinkText(chatLink(name)) : "Letters, numbers and dashes. This becomes the link."}</p></div>
          <div><label htmlFor="nc-pw" className="mb-1 block text-xs font-semibold text-muted-foreground">Chat password <span className="font-normal">(you give this to the people you invite)</span></label>
            <Input id="nc-pw" required minLength={6} maxLength={72} type="text" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="6 or more characters" className={field} /></div>
          <div><label htmlFor="nc-em" className="mb-1 block text-xs font-semibold text-muted-foreground">Only allow these emails <span className="font-normal">(optional)</span></label>
            <Input id="nc-em" value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="a@x.com, b@y.com" className={field} /></div>
          {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-sm text-red-300">{error}</p>}
          <Button type="submit" disabled={busy} className="w-full gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 text-white">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Create channel</Button>
        </form>)}
    </Modal>
  );
}

const rand = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31]).join("");

/** Owner tools: add a person with their own password, remove people, change the chat password. */
export function ManagePeopleDialog({ creds, onClose }: { creds: ChatCreds; onClose: () => void }) {
  const [info, setInfo] = useState<OwnerInfo | null>(null);
  const [error, setError] = useState(""), [note, setNote] = useState("");
  const [email, setEmail] = useState(""), [name, setName] = useState(""), [pw, setPw] = useState(rand());
  const [added, setAdded] = useState<{ email: string; pw: string } | null>(null);
  const [newChatPw, setNewChatPw] = useState("");
  const load = async () => setInfo(await ownerInfo(creds));
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  const add = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setNote("");
    const s = await ownerAdd(creds, email.trim(), name.trim(), pw);
    if (s !== "ok") { setError(statusText(s)); return; }
    setAdded({ email: email.trim().toLowerCase(), pw }); setEmail(""); setName(""); setPw(rand()); load();
  };
  const remove = async (target: string) => {
    if (!window.confirm(`Remove ${target} from this chat? They will not be able to open it again.`)) return;
    const s = await ownerRemove(creds, target); if (s !== "ok") setError(statusText(s)); else load();
  };
  const changePw = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setNote("");
    const s = await ownerSetPassword(creds, newChatPw); if (s !== "ok") setError(statusText(s)); else { setNote("Chat password changed. Share the new one with people who still need to join."); setNewChatPw(""); }
  };
  const link = chatLink(creds.slug);
  return (
    <Modal title="Manage people" onClose={onClose}>
      {!info ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
        : !info.owner ? <p className="text-sm text-muted-foreground">Only the person who made this chat can manage people{info.status !== "ok" ? ` (${statusText(info.status)})` : ""}.</p> : (
        <div className="space-y-5 text-sm">
          {error && <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 text-red-300">{error}</p>}
          {note && <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-emerald-300">{note}</p>}
          <form onSubmit={add} className="space-y-2">
            <p className="flex items-center gap-1.5 font-semibold"><UserPlus className="h-4 w-4" /> Add a person</p>
            <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Their name" maxLength={40} className={field} aria-label="Their name" />
            <Input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Their email" className={field} aria-label="Their email" />
            <div className="flex gap-2"><Input required minLength={6} maxLength={72} value={pw} onChange={(e) => setPw(e.target.value)} className={field} aria-label="Their password" /><Button type="button" variant="secondary" onClick={() => setPw(rand())}>New</Button></div>
            <p className="text-[11px] text-muted-foreground">They sign in with their email and this password. They can use “Sign in” on the chat link — no chat password needed.</p>
            <Button type="submit" className="w-full">Add person</Button>
          </form>
          {added && <div className="rounded-xl bg-white/5 p-3"><p className="mb-2 text-xs text-muted-foreground">Added. Send them this:</p>
            <CopyBtn label="Copy invite" text={`You're invited to a private chat.\n${link}\nEmail: ${added.email}\nPassword: ${added.pw}\n\nOpen the link, choose “Sign in”, and enter the email and password.`} /></div>}
          <div><p className="mb-2 font-semibold">People ({info.members?.length || 0})</p>
            <ul className="space-y-1.5">{(info.members || []).map((m) => (
              <li key={m.email} className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2"><span className="min-w-0 flex-1"><b className="block truncate">{m.name || m.email.split("@")[0]}</b><span className="block truncate text-xs text-muted-foreground">{m.email}</span></span>
                {m.email !== creds.email.toLowerCase() && <button type="button" aria-label={`Remove ${m.email}`} onClick={() => remove(m.email)} className="rounded-lg p-1.5 text-red-300 hover:bg-red-500/15"><Trash2 className="h-4 w-4" /></button>}</li>))}</ul></div>
          <form onSubmit={changePw} className="space-y-2">
            <p className="flex items-center gap-1.5 font-semibold"><KeyRound className="h-4 w-4" /> Change the chat password</p>
            <div className="flex gap-2"><Input required minLength={6} maxLength={72} value={newChatPw} onChange={(e) => setNewChatPw(e.target.value)} placeholder="New chat password" className={field} aria-label="New chat password" /><Button type="submit" variant="secondary">Change</Button></div>
            <p className="text-[11px] text-muted-foreground">Only people joining with the link need it. People already inside keep their own password.</p>
          </form>
        </div>)}
    </Modal>
  );
}
