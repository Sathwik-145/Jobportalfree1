import { useCallback, useEffect, useState } from "react";
import { Lock, Trash2, RefreshCw, ExternalLink, Loader2, ChevronDown, UserMinus, Clock, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/PageHeader";
import AdminChatLive from "@/pages/admin/AdminChatLive";
import AdminChatControls from "@/pages/admin/AdminChatControls";
import { supabase } from "@/lib/db-client";
import { adminListChats, chatLink, formatDuration, removeMember, shortLinkText, type AdminChat } from "@/lib/privateChat";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "—");
const totalSeconds = (c: AdminChat) => c.people.reduce((n, p) => n + (p.seconds || 0), 0);

/** Every private chat: name, who made it, when, who is in it and how long each person has spent. Message text is shown only in the Live tab's read-only view. */
function ChatsList() {
  const [rows, setRows] = useState<AdminChat[] | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(async () => {
    setError("");
    try { setRows(await adminListChats()); } catch (e: any) { setError(e.message); setRows([]); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const remove = async (slug: string) => {
    if (!window.confirm(`Delete the chat “${slug}” and all its messages? This cannot be undone.`)) return;
    const { error: err } = await (supabase as any).from("private_chats").delete().eq("slug", slug);
    if (err) toast.error("Could not delete"); else { toast.success("Chat deleted"); load(); }
  };
  const kick = async (slug: string, email: string) => {
    if (!window.confirm(`Remove ${email} from “${slug}”? They will not be able to open it again.`)) return;
    try { await removeMember(slug, email); toast.success(`${email} removed`); load(); } catch (e: any) { toast.error(e.message); }
  };
  return (
    <div className="space-y-5">
      <div className="flex justify-end"><Button variant="outline" className="gap-2" onClick={load}><RefreshCw className="h-4 w-4" /> Refresh</Button></div>
      {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {rows === null ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
        : rows.length === 0 && !error ? <p className="surface p-6 text-sm text-muted-foreground">No private chats yet.</p> : (
          <ul className="space-y-3">{rows.map((r) => (
            <li key={r.slug} className="surface overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0"><b className="block truncate text-base">{r.slug}</b>
                  <a href={chatLink(r.slug)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-primary">{shortLinkText(chatLink(r.slug))} <ExternalLink className="h-3 w-3" /></a>
                  <p className="mt-1 text-xs text-muted-foreground">Created by <b className="text-foreground">{r.creator_name || r.creator_email || "unknown"}</b>{r.creator_name && r.creator_email ? ` (${r.creator_email})` : ""} · {when(r.created_at)}</p></div>
                <div className="flex flex-wrap items-center gap-4 text-sm">
                  <span className="inline-flex items-center gap-1" title="People"><b>{r.people.length}</b> people</span>
                  <span className="inline-flex items-center gap-1" title="Total time spent by everyone"><Clock className="h-3.5 w-3.5" /> {formatDuration(totalSeconds(r))}</span>
                  <span className="inline-flex items-center gap-1" title="Messages"><MessageSquare className="h-3.5 w-3.5" /> {r.messages}</span>
                  <Button size="sm" variant="outline" className="gap-1" onClick={() => setOpen(open === r.slug ? null : r.slug)} aria-expanded={open === r.slug}>People <ChevronDown className={`h-4 w-4 transition-transform ${open === r.slug ? "rotate-180" : ""}`} /></Button>
                  <Button size="icon" variant="ghost" aria-label={`Delete ${r.slug}`} onClick={() => remove(r.slug)}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                </div>
              </div>
              {open === r.slug && (
                <div className="overflow-x-auto border-t bg-muted/30">
                  <table className="w-full min-w-[36rem] text-sm">
                    <thead><tr className="text-left text-xs uppercase tracking-wide text-muted-foreground"><th className="p-3">Person</th><th className="p-3">Role</th><th className="p-3">Signed up</th><th className="p-3">Time spent</th><th className="p-3">First seen</th><th className="p-3">Last seen</th><th className="p-3" /></tr></thead>
                    <tbody>
                      {r.people.length === 0 && <tr><td colSpan={7} className="p-3 text-muted-foreground">Nobody has entered yet.</td></tr>}
                      {r.people.map((p) => (
                        <tr key={p.email} className="border-t">
                          <td className="p-3"><b>{p.name || p.email.split("@")[0]}</b><span className="block text-xs text-muted-foreground">{p.email}{p.joined ? "" : " · not joined yet"}</span></td>
                          <td className="p-3 text-xs">{p.is_creator ? <b className="rounded bg-primary/10 px-1.5 py-0.5 text-primary">Creator</b> : p.joined ? "Member" : "Invited"}</td>
                          <td className="p-3 whitespace-nowrap text-xs">{p.is_creator && !p.joined ? "Site account" : when(p.joined_at ?? null)}</td>
                          <td className="p-3 font-semibold">{formatDuration(p.seconds)}</td>
                          <td className="p-3 whitespace-nowrap text-xs">{when(p.first_seen)}</td>
                          <td className="p-3 whitespace-nowrap text-xs">{when(p.last_seen)}</td>
                          <td className="p-3 text-right"><Button size="sm" variant="ghost" className="gap-1 text-destructive" onClick={() => kick(r.slug, p.email)}><UserMinus className="h-4 w-4" /> Remove</Button></td>
                        </tr>))}
                    </tbody>
                  </table>
                  {r.removed.length > 0 && <p className="border-t p-3 text-xs text-muted-foreground">Removed: {r.removed.join(", ")}</p>}
                </div>)}
            </li>))}</ul>)}
    </div>
  );
}

/** Two tabs: Live (who is creating and using chats right now, with a read-only live view) and Chats (the full list). */
export default function AdminChats() {
  const [tab, setTab] = useState<"live" | "chats" | "controls">("live");
  return (
    <div className="space-y-5">
      <PageHeader icon={Lock} eyebrow="Admin" title="Private chats" description="Watch who is creating and using private chats, live. The Privacy page tells people that the administrator can view chat activity and messages for safety." />
      <div role="tablist" className="inline-flex rounded-xl bg-muted p-1 text-sm font-semibold">
        {([["live", "Live"], ["chats", "All chats"], ["controls", "Controls"]] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className={`rounded-lg px-4 py-1.5 transition ${tab === id ? "bg-background shadow" : "text-muted-foreground"}`}>{label}</button>))}
      </div>
      {tab === "live" ? <AdminChatLive /> : tab === "chats" ? <ChatsList /> : <AdminChatControls />}
    </div>
  );
}
