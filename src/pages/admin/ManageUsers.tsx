import DateRangeFilter, { inRange } from "@/components/DateRangeFilter";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/db-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { Search, Pencil, Trash2, MessageSquare, Download, BadgeCheck, Send } from "lucide-react";
import { mailRequestHeaders } from "@/exam/lib/mailRequest";
import * as XLSX from "xlsx";

interface UserRow {
  user_id: string;
  full_name: string | null;
  email: string | null;
  college: string | null;
  phone: string | null;
  location: string | null;
  created_at: string;
  email_verified?: boolean | null;
}


const STATUS_LABEL: Record<string, [string, string]> = {
  sent: ["Handed to mail provider", "text-primary"],
  failed: ["Failed", "text-destructive"],
  no_link: ["Not sent (no link)", "text-warning"],
  not_configured: ["Not sent (no mail key)", "text-destructive"],
  db_error: ["Database error", "text-destructive"],
};

/** What happened to each verification email, plus a button to send a test mail to yourself. */
function VerifyMailStatus() {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  const [info, setInfo] = useState<{ brevoKey?: boolean; sender?: string }>({});
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const load = async () => {
    try {
      const r = await fetch("/api/public/verify-log", { method: "POST", headers: await mailRequestHeaders(), body: "{}" });
      const j = await r.json(); if (r.ok) { setRows(j.rows || []); setInfo({ brevoKey: j.brevoKey, sender: j.sender }); }
    } catch { /* ignore */ }
  };
  useEffect(() => { if (!open) return; load(); const i = setInterval(load, 8000); return () => clearInterval(i); }, [open]);
  const test = async () => {
    setBusy(true); setMsg("");
    try {
      const r = await fetch("/api/public/verify-log", { method: "POST", headers: await mailRequestHeaders(), body: JSON.stringify({ test: to }) });
      const j = await r.json();
      setMsg(j.ok ? "Test email accepted by the mail provider. Check that inbox (and spam)." : `Not sent: ${j.error || "unknown error"}`);
      load();
    } catch { setMsg("Network problem"); }
    setBusy(false);
  };
  return (
    <div className="mb-4 rounded-xl border bg-card p-3 text-sm">
      <button className="flex w-full items-center gap-2 text-left font-medium" onClick={() => setOpen(!open)}>
        Verification emails: delivery status <span className="ml-auto text-xs text-muted-foreground">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <p className="text-xs text-muted-foreground">
            Mail key: <b className={info.brevoKey ? "text-primary" : "text-destructive"}>{info.brevoKey ? "set" : "NOT set"}</b>
            {info.sender ? <> · Sender: <b>{info.sender}</b></> : <> · Sender: from Portal settings</>}. “Handed to mail provider” means Brevo accepted it; it cannot tell us if the inbox opened it.
          </p>
          <div className="flex flex-wrap gap-2">
            <Input placeholder="send a test email to…" className="h-9 max-w-xs flex-1" value={to} onChange={(e) => setTo(e.target.value)} />
            <Button size="sm" variant="outline" className="h-9" disabled={busy || !to} onClick={test}>{busy ? "Sending…" : "Send test email"}</Button>
          </div>
          {msg && <p className="text-xs">{msg}</p>}
          <div className="max-h-72 space-y-2 overflow-auto">
            {rows.length === 0 ? <p className="text-xs text-muted-foreground">No verification emails yet.</p> : rows.map((r, i) => {
              const [label, cls] = STATUS_LABEL[r.status] || [r.status, ""];
              return (
                <div key={i} className="rounded-lg border p-2">
                  <div className="flex flex-wrap items-center gap-2"><span className="break-all font-medium">{r.email}</span><span className={`text-xs font-bold ${cls}`}>{label}</span><span className="ml-auto text-[11px] text-muted-foreground">{new Date(r.at).toLocaleString()}</span></div>
                  <p className="mt-1 break-words text-xs text-muted-foreground">{r.detail}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

const ManageUsers = () => {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [search, setSearch] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });
  const [editUser, setEditUser] = useState<UserRow | null>(null);
  const [editForm, setEditForm] = useState({ full_name: "", email: "", college: "", phone: "", location: "" });
  const [deleteUser, setDeleteUser] = useState<UserRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [msgUser, setMsgUser] = useState<UserRow | null>(null);
  const [msgForm, setMsgForm] = useState({ title: "", message: "" });
  const [sending, setSending] = useState(false);
  const { toast } = useToast();
  const [onlyPending, setOnlyPending] = useState(false);
  const approve = async (u: UserRow) => {
    const { error } = await supabase.from("profiles").update({ email_verified: true, verify_token: null }).eq("user_id", u.user_id);
    if (error) { toast({ title: "Could not approve", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Approved", description: `${u.email} can now sign in.` });
    fetchUsers();
  };
  const resendLink = async (u: UserRow) => {
    try {
      const r = await fetch("/api/public/send-verification", { method: "POST", headers: await mailRequestHeaders(), body: JSON.stringify({ email: u.email }) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) toast({ title: "Link sent", description: `A new verification link went to ${u.email}.` });
      else toast({ title: "Not sent", description: j?.error || "Could not send. You can approve this person directly.", variant: "destructive" });
    } catch { toast({ title: "Not sent", description: "Network problem.", variant: "destructive" }); }
  };

  useEffect(() => { fetchUsers(); }, []);

  const fetchUsers = async () => {
    const { data } = await supabase
      .from("profiles")
      .select("user_id, full_name, email, college, phone, location, created_at, email_verified")
      .order("created_at", { ascending: false });
    setUsers(data || []);
  };

  const pendingCount = users.filter((u) => u.email_verified === false).length;
  const filtered = users.filter((u) => inRange(u.created_at, range)).filter((u) => !onlyPending || u.email_verified === false).filter((u) =>
    !search || [u.full_name, u.email, u.college].some((f) => f?.toLowerCase().includes(search.toLowerCase()))
  );

  const openEdit = (u: UserRow) => {
    setEditUser(u);
    setEditForm({
      full_name: u.full_name || "",
      email: u.email || "",
      college: u.college || "",
      phone: u.phone || "",
      location: u.location || "",
    });
  };

  const handleSave = async () => {
    if (!editUser) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        full_name: editForm.full_name || null,
        email: editForm.email || null,
        college: editForm.college || null,
        phone: editForm.phone || null,
        location: editForm.location || null,
      })
      .eq("user_id", editUser.user_id);
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Updated", description: "User details have been saved." });
      setEditUser(null);
      fetchUsers();
    }
    setSaving(false);
  };

  // Removes the login itself (not just the profile) so the same email can register again.
  const removeLogin = async (arg: { _user_id?: string | null; _email?: string | null }) => {
    const { data, error } = await (supabase as any).rpc("admin_delete_user", { _user_id: arg._user_id ?? null, _email: arg._email ?? null });
    if (error) throw new Error(/admin_delete_user/.test(error.message) && /not exist|find|schema cache/i.test(error.message) ? "Run database/upgrade-delete-user.sql in Supabase once, then try again." : error.message);
    return Number(data) || 0;
  };
  const handleDelete = async () => {
    if (!deleteUser) return;
    try {
      await removeLogin({ _user_id: deleteUser.user_id, _email: deleteUser.email });
      toast({ title: "Deleted", description: "The account is fully removed. This email can register again." });
      setUsers((prev) => prev.filter((u) => u.user_id !== deleteUser.user_id));
    } catch (e: any) {
      toast({ title: "Could not delete", description: e?.message || "Error", variant: "destructive" });
    }
    setDeleteUser(null);
  };
  const [freeEmail, setFreeEmail] = useState("");
  const freeUp = async () => {
    const em = freeEmail.trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) { toast({ title: "Enter a valid email", variant: "destructive" }); return; }
    try {
      const n = await removeLogin({ _email: em });
      toast({ title: n ? "Email freed" : "Nothing to remove", description: n ? `${em} can register again.` : "No leftover login was found for that email." });
      setFreeEmail(""); fetchUsers();
    } catch (e: any) { toast({ title: "Could not free the email", description: e?.message || "Error", variant: "destructive" }); }
  };

  const openMessage = (u: UserRow) => {
    setMsgUser(u);
    setMsgForm({ title: "", message: "" });
  };

  const handleSendMessage = async () => {
    if (!msgUser || !msgForm.title.trim()) return;
    setSending(true);
    const { error } = await supabase.from("notifications").insert({
      user_id: msgUser.user_id,
      title: msgForm.title.trim(),
      message: msgForm.message.trim() || null,
    });
    if (error) {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Sent", description: `Notification sent to ${msgUser.full_name || msgUser.email || "user"}.` });
      setMsgUser(null);
    }
    setSending(false);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6 rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 via-card to-accent/30 p-6">
        <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight">User Management</h2>
        <Button size="sm" className="gap-1" onClick={() => {
          const rows = users.map(u => ({
            Name: u.full_name || "",
            Email: u.email || "",
            College: u.college || "",
            Phone: u.phone || "",
            Location: u.location || "",
            Joined: new Date(u.created_at).toLocaleDateString(),
          }));
          const ws = XLSX.utils.json_to_sheet(rows);
          const wb = XLSX.utils.book_new();
          XLSX.utils.book_append_sheet(wb, ws, "Users");
          XLSX.writeFile(wb, "users.xlsx");
        }}>
          <Download className="w-4 h-4" /> Export Excel
        </Button>
      </div>
      <VerifyMailStatus />
      <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border bg-card p-3 text-sm">
        <span className="font-medium">Email says “already registered”?</span>
        <Input placeholder="that email address" className="h-9 max-w-xs flex-1" value={freeEmail} onChange={(e) => setFreeEmail(e.target.value)} />
        <Button size="sm" variant="outline" className="h-9" onClick={freeUp}>Free this email</Button>
      </div>
      {pendingCount > 0 && (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 p-3 text-sm">
          <span><b>{pendingCount}</b> {pendingCount === 1 ? "person has" : "people have"} not verified their email yet.</span>
          <Button size="sm" variant="outline" className="ml-auto h-8" onClick={() => setOnlyPending(!onlyPending)}>{onlyPending ? "Show everyone" : "Show only pending"}</Button>
        </div>
      )}
      <div className="relative max-w-sm mb-4">
        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Search users..." className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      <div className="mb-3"><DateRangeFilter value={range} onChange={setRange} /></div>
      <p className="text-sm text-muted-foreground mb-4">{filtered.length} users</p>

      {/* Mobile: card layout */}
      <div className="md:hidden space-y-3">
        {filtered.map((u) => (
          <Card key={u.user_id} className="rounded-2xl border-border/60 shadow-sm">
            <CardContent className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-medium truncate">{u.full_name || "—"} {u.email_verified === false && <span className="ml-1 rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-bold text-warning">Pending verification</span>}</p>
                <p className="text-sm text-muted-foreground truncate">{u.email || "—"}</p>
                <p className="text-xs text-muted-foreground">{u.college || ""} • {new Date(u.created_at).toLocaleDateString()}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {u.email_verified === false && (<>
<Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={() => approve(u)} title="Approve now (skip email)"><BadgeCheck className="h-4 w-4" /></Button>
<Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => resendLink(u)} title="Resend verification link"><Send className="h-4 w-4" /></Button>
</>)}
<Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={() => openMessage(u)} title="Send Notification">
                  <MessageSquare className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(u)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setDeleteUser(u)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Desktop: table layout */}
      <div className="hidden md:block rounded-2xl border border-border/60 bg-card shadow-sm overflow-x-auto">
        <table className="w-full">
          <thead>
            <tr className="border-b bg-muted/60">
              <th className="text-left p-3 text-sm font-medium text-muted-foreground">Name</th>
              <th className="text-left p-3 text-sm font-medium text-muted-foreground">Email</th>
              <th className="text-left p-3 text-sm font-medium text-muted-foreground">College</th>
              <th className="text-left p-3 text-sm font-medium text-muted-foreground">Joined</th>
              <th className="text-right p-3 text-sm font-medium text-muted-foreground">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.user_id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                <td className="p-3 font-medium">{u.full_name || "—"}</td>
                <td className="p-3">{u.email || "—"} {u.email_verified === false && <span className="ml-1 rounded-full bg-warning/15 px-2 py-0.5 text-[10px] font-bold text-warning">Pending verification</span>}</td>
                <td className="p-3">{u.college || "—"}</td>
                <td className="p-3 text-sm text-muted-foreground">{new Date(u.created_at).toLocaleString()}</td>
                <td className="p-3 text-right">
                  <div className="flex items-center justify-end gap-1">
                    {u.email_verified === false && (<>
<Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={() => approve(u)} title="Approve now (skip email)"><BadgeCheck className="h-4 w-4" /></Button>
<Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => resendLink(u)} title="Resend verification link"><Send className="h-4 w-4" /></Button>
</>)}
<Button variant="ghost" size="icon" className="h-8 w-8 text-primary" onClick={() => openMessage(u)} title="Send Notification">
                      <MessageSquare className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(u)}>
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => setDeleteUser(u)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Edit Dialog */}
      <Dialog open={!!editUser} onOpenChange={(open) => !open && setEditUser(null)}>
        <DialogContent className="mx-4 max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit User</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-2"><Label>Full Name</Label><Input value={editForm.full_name} onChange={(e) => setEditForm((p) => ({ ...p, full_name: e.target.value }))} /></div>
            <div className="space-y-2"><Label>Email</Label><Input value={editForm.email} onChange={(e) => setEditForm((p) => ({ ...p, email: e.target.value }))} /></div>
            <div className="space-y-2"><Label>College</Label><Input value={editForm.college} onChange={(e) => setEditForm((p) => ({ ...p, college: e.target.value }))} /></div>
            <div className="space-y-2"><Label>Phone</Label><Input value={editForm.phone} onChange={(e) => setEditForm((p) => ({ ...p, phone: e.target.value }))} /></div>
            <div className="space-y-2"><Label>Location</Label><Input value={editForm.location} onChange={(e) => setEditForm((p) => ({ ...p, location: e.target.value }))} /></div>
            <Button onClick={handleSave} disabled={saving} className="w-full">{saving ? "Saving..." : "Save Changes"}</Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Send Notification Dialog */}
      <Dialog open={!!msgUser} onOpenChange={(open) => !open && setMsgUser(null)}>
        <DialogContent className="mx-4 max-w-lg">
          <DialogHeader>
            <DialogTitle>Send Notification to {msgUser?.full_name || msgUser?.email || "User"}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div className="space-y-2">
              <Label>Title *</Label>
              <Input placeholder="Notification title" value={msgForm.title} onChange={(e) => setMsgForm((p) => ({ ...p, title: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Message (optional)</Label>
              <Textarea placeholder="Additional details..." rows={3} value={msgForm.message} onChange={(e) => setMsgForm((p) => ({ ...p, message: e.target.value }))} />
            </div>
            <Button onClick={handleSendMessage} disabled={sending || !msgForm.title.trim()} className="w-full">
              {sending ? "Sending..." : "Send Notification"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <AlertDialog open={!!deleteUser} onOpenChange={(open) => !open && setDeleteUser(null)}>
        <AlertDialogContent className="mx-4 max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete User</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <strong>{deleteUser?.full_name || deleteUser?.email || "this user"}</strong>?
              This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ManageUsers;