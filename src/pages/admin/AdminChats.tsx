import { useCallback, useEffect, useState } from "react";
import { Lock, Trash2, RefreshCw, ExternalLink, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import PageHeader from "@/components/PageHeader";
import { supabase } from "@/lib/db-client";
import { adminListChats, chatLink, shortLinkText, type AdminChat } from "@/lib/privateChat";

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : "—");

/** Every private chat: its name, who made it, when, who is in it. Message text is never shown here. */
export default function AdminChats() {
  const [rows, setRows] = useState<AdminChat[] | null>(null);
  const [error, setError] = useState("");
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
  return (
    <div className="space-y-5">
      <PageHeader icon={Lock} eyebrow="Admin" title="Private chats" description="Every private chat: the chat name, who created it, when, and who can enter. For privacy, the messages themselves are not shown here."
        actions={<Button variant="outline" className="gap-2" onClick={load}><RefreshCw className="h-4 w-4" /> Refresh</Button>} />
      {error && <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</p>}
      {rows === null ? <p className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" /> Loading…</p>
        : rows.length === 0 && !error ? <p className="surface p-6 text-sm text-muted-foreground">No private chats yet.</p> : (
          <div className="surface overflow-x-auto">
            <table className="w-full min-w-[44rem] text-sm">
              <thead><tr className="border-b text-left text-xs uppercase tracking-wide text-muted-foreground"><th className="p-3">Chat name</th><th className="p-3">Created by</th><th className="p-3">Created</th><th className="p-3">People</th><th className="p-3">Messages</th><th className="p-3">Last message</th><th className="p-3" /></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={r.slug} className="border-b last:border-0 align-top">
                  <td className="p-3"><b className="block">{r.slug}</b><a href={chatLink(r.slug)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-primary">{shortLinkText(chatLink(r.slug))} <ExternalLink className="h-3 w-3" /></a></td>
                  <td className="p-3">{r.creator_name || "—"}<span className="block text-xs text-muted-foreground">{r.creator_email || "unknown"}</span></td>
                  <td className="p-3 whitespace-nowrap">{when(r.created_at)}</td>
                  <td className="p-3">{r.members.length ? r.members.map((m) => <span key={m} className="block text-xs">{m}</span>) : <span className="text-xs text-muted-foreground">anyone with the password</span>}</td>
                  <td className="p-3">{r.messages}</td>
                  <td className="p-3 whitespace-nowrap">{when(r.last_message_at)}</td>
                  <td className="p-3"><Button size="icon" variant="ghost" aria-label={`Delete ${r.slug}`} onClick={() => remove(r.slug)}><Trash2 className="h-4 w-4 text-destructive" /></Button></td>
                </tr>))}</tbody>
            </table>
          </div>)}
    </div>
  );
}
