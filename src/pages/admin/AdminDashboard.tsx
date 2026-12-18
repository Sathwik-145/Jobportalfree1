import { useEffect, useLayoutEffect, useRef, useState } from "react";
import AdminCommandPalette from "@/components/AdminCommandPalette";
import { UpcomingFestivalsCard } from "@/components/UpcomingFestivals";
import { Keyboard, Hammer, Lock, Rocket, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Link, Outlet, useLocation } from '@/lib/router-compat';
import { supabase } from "@/lib/db-client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import Navbar from "@/components/Navbar";
import HeadlineTicker from "@/components/HeadlineTicker";
import { useToast } from "@/hooks/use-toast";
import { Code2 } from "lucide-react";
import { Briefcase, Users, FileText, Settings, PlusCircle, BarChart3, UserPlus, Megaphone, Send, Loader2, Newspaper, Monitor, MessageCircle, TrendingUp, Upload, Kanban, LayoutDashboard, Palette, ClipboardList, Award, Brain, GraduationCap, Mail, PartyPopper, MailCheck, KeyRound, Globe, DatabaseBackup, Video } from "lucide-react";
import { getLastBackup, formatBackupDate } from "@/pages/admin/BackupData";
import { cn } from "@/lib/utils";
import { checkAdminSession } from "@/lib/adminSessions";
import { SlidersHorizontal, BellRing } from "lucide-react";
import { AdminApprovalGate } from "@/components/AdminApproval";
import { PIPELINE, STATUS_BADGE, normalizeStatus, statusLabel } from "@/lib/applicationStatus";
import { formatDistanceToNow } from "date-fns";

const AdminDashboard = () => {
  const location = useLocation();
  const navRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem('job-admin-nav') || '{}');
      nav.scrollTop = saved.top || 0;
      nav.scrollLeft = saved.left || 0;
    } catch {}
    const save = () => {
      try { sessionStorage.setItem('job-admin-nav', JSON.stringify({ top: nav.scrollTop, left: nav.scrollLeft })); } catch {}
    };
    nav.addEventListener('scroll', save, { passive: true });
    nav.addEventListener('click', save, true);
    return () => { nav.removeEventListener('scroll', save); nav.removeEventListener('click', save, true); };
  }, [location.pathname]);

  const { isAdmin, isSubadmin, subadminPerms } = useAuth();
  const { toast } = useToast();
  const [stats, setStats] = useState({ jobs: 0, activeJobs: 0, applications: 0, users: 0, newUsers: 0, newApps: 0 });
  const [pipeline, setPipeline] = useState<Record<string, number>>({});
  const [recent, setRecent] = useState<{ id: string; status: string; created_at: string; jobs: { title: string; company: string } | null }[]>([]);
  const [annTitle, setAnnTitle] = useState("");
  const [annMessage, setAnnMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  useEffect(() => { getLastBackup().then(setLastBackup); }, []);

  const handleAnnouncement = async () => {
    if (!annTitle.trim()) {
      toast({ title: "Enter a title", variant: "destructive" });
      return;
    }
    setSending(true);
    // Get all user IDs
    const { data: profiles } = await supabase.from("profiles").select("user_id");
    if (profiles && profiles.length > 0) {
      const rows = profiles.map((p) => ({
        user_id: p.user_id,
        title: annTitle.trim(),
        message: annMessage.trim() || null,
      }));
      const { error } = await supabase.from("notifications").insert(rows);
      if (error) {
        toast({ title: "Failed to send", description: error.message, variant: "destructive" });
      } else {
        toast({ title: "Announcement sent!", description: `Sent to ${profiles.length} users` });
        setAnnTitle("");
        setAnnMessage("");
      }
    }
    setSending(false);
  };

  useEffect(() => {
    fetchStats();
  }, []);

  // Logged out remotely from "Admin Controls" → sign this device out too.
  useEffect(() => {
    const tick = async () => { if (!(await checkAdminSession())) { await supabase.auth.signOut(); window.location.href = "/login"; } };
    tick(); const t = setInterval(tick, 60000); return () => clearInterval(t);
  }, []);

  const fetchStats = async () => {
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const head = { count: "exact" as const, head: true };
    const [jobsRes, activeRes, appsRes, usersRes, newUsersRes, newAppsRes, statusRes, recentRes] = await Promise.all([
      supabase.from("jobs").select("id", head),
      supabase.from("jobs").select("id", head).eq("is_active", true),
      supabase.from("applications").select("id", head),
      supabase.from("profiles").select("id", head),
      supabase.from("profiles").select("id", head).gte("created_at", weekAgo),
      supabase.from("applications").select("id", head).gte("created_at", weekAgo),
      supabase.from("applications").select("status").limit(5000),
      supabase.from("applications").select("id, status, created_at, jobs(title, company)").order("created_at", { ascending: false }).limit(6),
    ]);
    setStats({
      jobs: jobsRes.count || 0, activeJobs: activeRes.count || 0, applications: appsRes.count || 0,
      users: usersRes.count || 0, newUsers: newUsersRes.count || 0, newApps: newAppsRes.count || 0,
    });
    const counts: Record<string, number> = {};
    for (const r of (statusRes.data as any[]) || []) { const k = normalizeStatus(r.status); counts[k] = (counts[k] || 0) + 1; }
    setPipeline(counts);
    setRecent(((recentRes.data as any[]) || []));
  };

  const allNavItems = [
    { group: "Home", to: "/admin", label: "Overview", icon: BarChart3, exact: true, perm: null },
    { group: "Jobs", to: "/admin/find-jobs", label: "Find Recent Jobs", icon: Globe, perm: "can_manage_jobs" },
    { group: "Jobs", to: "/admin/post-job", label: "Post Job", icon: PlusCircle, perm: "can_manage_jobs" },
    { group: "Jobs", to: "/admin/bulk-import", label: "Bulk Import", icon: Upload, perm: "can_manage_jobs" },
    { group: "Jobs", to: "/admin/manage-jobs", label: "Manage Jobs", icon: Briefcase, perm: "can_manage_jobs" },
    { group: "Candidates", to: "/admin/applications", label: "Applications", icon: FileText, perm: "can_view_applications" },
    { group: "Candidates", to: "/admin/tracking", label: "Tracking", icon: Kanban, perm: "can_view_applications" },
    { group: "Candidates", to: "/admin/users", label: "Users", icon: Users, perm: "can_view_users", adminOnly: true },
    { group: "Candidates", to: "/admin/signups", label: "New Sign-ups", icon: MailCheck, perm: null, adminOnly: true },
    { group: "Candidates", to: "/admin/job-alerts", label: "Job Alerts", icon: BellRing, perm: null, adminOnly: true },
    { group: "Candidates", to: "/admin/analytics", label: "Analytics", icon: TrendingUp, perm: "can_view_analytics" },
    { group: "Messages & mail", to: "/admin/messages", label: "Messages", icon: MessageCircle, perm: "can_view_messages" },
    { group: "Messages & mail", to: "/admin/chats", label: "Private Chats", icon: Lock, perm: null, adminOnly: true },
    { group: "Messages & mail", to: "/admin/mail", label: "Send Mail", icon: Mail, perm: null, adminOnly: true },
    { group: "Messages & mail", to: "/admin/festival-mails", label: "Festival Mails", icon: Mail, perm: null, adminOnly: true },
    { group: "Website", to: "/admin/features", label: "Feature releases", icon: Rocket, perm: null, adminOnly: true },
    { group: "Website", to: "/admin/shortcuts", label: "Keyboard shortcuts", icon: Keyboard, perm: null, adminOnly: true },
    { group: "Website", to: "/admin/roadmap", label: "Roadmap (We’re building)", icon: Hammer, perm: null, adminOnly: true },
    { group: "Website", to: "/admin/landing", label: "Landing Page", icon: LayoutDashboard, perm: null, adminOnly: true },
    { group: "Website", to: "/admin/theme", label: "Theme", icon: Palette, perm: null, adminOnly: true },
    { group: "Website", to: "/admin/festivals", label: "Festivals", icon: PartyPopper, perm: null, adminOnly: true },
    { group: "Website", to: "/admin/headlines", label: "Headlines", icon: Newspaper, perm: "can_manage_headlines" },
    { group: "Website", to: "/admin/promo-banners", label: "Banners", icon: Monitor, perm: "can_manage_banners" },
    { group: "Website", to: "/admin/templates", label: "Resume Templates", icon: Settings, perm: "can_manage_templates" },
    { group: "Learning", to: "/admin/assessments", label: "Assessments", icon: ClipboardList, perm: null, adminOnly: true },
    { group: "Learning", to: "/admin/concepts", label: "Important Concepts", icon: Brain, perm: null, adminOnly: true },
    { group: "Learning", to: "/interview-prep", label: "Edit Interview Prep", icon: GraduationCap, perm: null, adminOnly: true, external: true },
    { group: "Learning", to: "/certifications", label: "Edit Certifications", icon: Award, perm: null, adminOnly: true, external: true },
    { group: "CodeXam exams", to: "/exam-admin", label: "Open CodeXam admin", icon: Code2, perm: null, adminOnly: true, external: true },
    { group: "Security", to: "/admin/controls", label: "Admin Controls", icon: SlidersHorizontal, perm: null, adminOnly: true },
    { group: "Security", to: "/admin/security", label: "Admin Password", icon: KeyRound, perm: null, adminOnly: true },
    { group: "Security", to: "/admin/sub-admins", label: "Sub-Admins", icon: UserPlus, perm: null, adminOnly: true },
    { group: "Security", to: "/admin/backup", label: "Backup", icon: DatabaseBackup, perm: null, adminOnly: true },
  ];


  const navItems = allNavItems.filter(item => {
    if (isAdmin) return true;
    if (item.adminOnly) return false;
    if (!item.perm) return true;
    return subadminPerms ? (subadminPerms as any)[item.perm] : false;
  });

  const isOverview = location.pathname === "/admin";

  return (
    <div className="min-h-screen bg-muted/30">
      <AdminCommandPalette items={allNavItems.map((i) => ({ label: i.label, to: i.to, group: i.group }))} />
      <Navbar />
      <HeadlineTicker />
      <div className="container max-w-7xl mx-auto py-4 px-4 md:py-8">
        <div className="flex flex-col md:flex-row gap-4 md:gap-6 lg:gap-8 justify-center">
          {/* Sidebar - horizontal scroll on mobile, fixed-width card on desktop */}
          <aside className={cn("w-full shrink-0 md:sticky md:top-20 md:self-start transition-all", collapsed ? "md:w-16" : "md:w-60")}>
            <nav ref={navRef} className="admin-rail flex md:flex-col gap-1.5 overflow-x-auto md:overflow-y-auto md:max-h-[calc(100dvh-6rem)] overscroll-contain pb-2 md:p-3 -mx-1 px-1 md:mx-0">
              <button type="button" aria-label={collapsed ? "Expand menu" : "Collapse menu"} onClick={() => setCollapsed((c) => !c)} className="admin-rail-toggle hidden md:flex items-center justify-center h-8 rounded-lg">
                {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
              </button>
              {navItems.map((item, i) => {
                const showGroup = !collapsed && (i === 0 || navItems[i - 1].group !== item.group);
                const active = (item as any).exact ? location.pathname === item.to : location.pathname.startsWith(item.to) && item.to !== "/admin";
                return (
                  <div key={item.to} className="contents">
                  {showGroup && <p className="admin-rail-group hidden md:block px-2.5 pt-4 pb-1 text-[10px] font-bold uppercase tracking-[0.16em]">{item.group}</p>}
                  <Link to={item.to} title={item.label} aria-current={active ? "page" : undefined} className={cn("admin-rail-link", collapsed && "md:justify-center md:px-0")}>
                    <item.icon className="w-4 h-4 shrink-0" /> <span className={cn("truncate", collapsed && "md:hidden")}>{item.label}</span>
                    {(item as any).external && !collapsed && <span className="ml-auto hidden md:inline text-[9px] font-bold uppercase tracking-wider opacity-60">↗</span>}
                  </Link>
                  </div>
                );
              })}
            </nav>
          </aside>

          {/* Content */}
          <main className="flex-1 min-w-0 max-w-5xl mx-auto w-full md:pl-2"><AdminApprovalGate>
            {isOverview ? (
              <div>
                <header className="surface-ink relative mb-6 overflow-hidden p-6 md:p-8"><div className="grid-dots absolute inset-0 opacity-30" aria-hidden="true" /><div className="relative eyebrow mb-4"><LayoutDashboard className="h-3.5 w-3.5" /> Admin workspace</div><h1 className="relative font-display text-2xl md:text-4xl font-extrabold tracking-tight">Your command center</h1><p className="relative mt-3 max-w-lg text-sm leading-relaxed muted-on-ink">Jobs, candidates, mail, the website and the CodeXam exam portal — every admin tool in one place.</p><div className="relative mt-5 flex flex-wrap items-center gap-2"><Link to="/exam-admin" className="btn-pill btn-pill-accent h-9 text-xs"><Code2 className="h-3.5 w-3.5" /> Open CodeXam admin</Link><Link to="/admin/post-job" className="btn-pill h-9 border border-ink-foreground/20 text-xs text-ink-foreground hover:bg-ink-foreground/10"><PlusCircle className="h-3.5 w-3.5" /> Post a job</Link></div><Link to="/admin/backup" className="relative mt-4 inline-flex items-center gap-2 rounded-full border border-ink-foreground/15 bg-ink-foreground/5 px-3 py-1.5 text-xs font-medium text-ink-foreground hover:border-accent"><DatabaseBackup className="h-3.5 w-3.5 text-accent" /> Last backup: {formatBackupDate(lastBackup)}</Link></header>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4 mb-6">
                  {[
                    { icon: Briefcase, label: "Active jobs", value: stats.activeJobs, sub: `${stats.jobs} total`, to: "/admin/manage-jobs" },
                    { icon: FileText, label: "Applications", value: stats.applications, sub: `+${stats.newApps} this week`, to: "/admin/applications" },
                    { icon: Users, label: "Registered users", value: stats.users, sub: `+${stats.newUsers} this week`, to: "/admin/users" },
                    { icon: TrendingUp, label: "In interview / selected", value: (pipeline.interview || 0) + (pipeline.selected || 0), sub: `${pipeline.shortlisted || 0} shortlisted`, to: "/admin/tracking" },
                  ].map((c) => (
                    <Link key={c.label} to={c.to} className="group card-interactive rounded-2xl border border-border/60 bg-card p-4 shadow-sm md:p-5">
                      <c.icon className="mb-3 h-10 w-10 rounded-xl bg-primary/10 p-2.5 text-primary transition-transform group-hover:scale-110" />
                      <p className="font-display text-2xl font-bold md:text-3xl">{c.value}</p>
                      <p className="text-sm text-muted-foreground">{c.label}</p>
                      <p className="mt-1 text-xs font-medium text-primary">{c.sub}</p>
                    </Link>
                  ))}
                </div>

                <div className="mb-6 grid gap-4 lg:grid-cols-5">
                  <Card className="rounded-2xl border-border/60 shadow-sm lg:col-span-2">
                    <CardContent className="p-4 md:p-5">
                      <h3 className="mb-4 text-sm font-semibold md:text-base">Application pipeline</h3>
                      {stats.applications === 0 ? <p className="text-sm text-muted-foreground">No applications yet.</p> : (
                        <ul className="space-y-3">
                          {[...PIPELINE, "rejected"].map((k) => {
                            const n = pipeline[k] || 0;
                            return (
                              <li key={k}>
                                <div className="mb-1 flex justify-between text-xs"><span className="font-medium">{statusLabel(k)}</span><span className="text-muted-foreground">{n}</span></div>
                                <div className="h-2 overflow-hidden rounded-full bg-muted"><div className={cn("h-full rounded-full transition-all duration-700", k === "rejected" ? "bg-destructive/70" : "bg-primary")} style={{ width: `${Math.round((n / Math.max(1, stats.applications)) * 100)}%` }} /></div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                  <Card className="rounded-2xl border-border/60 shadow-sm lg:col-span-3">
                    <CardContent className="p-4 md:p-5">
                      <div className="mb-4"><UpcomingFestivalsCard /></div>
                      <div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-semibold md:text-base">Recent applications</h3><Link to="/admin/applications" className="link-grow text-xs font-medium text-primary">View all</Link></div>
                      {recent.length === 0 ? <p className="text-sm text-muted-foreground">Nothing yet. New applications show up here.</p> : (
                        <ul className="divide-y">
                          {recent.map((r) => (
                            <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                              <div className="min-w-0"><p className="truncate text-sm font-medium">{r.jobs?.title || "Job"}</p><p className="truncate text-xs text-muted-foreground">{r.jobs?.company || ""} · {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}</p></div>
                              <span className={cn("shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_BADGE[normalizeStatus(r.status)] || "bg-muted")}>{statusLabel(r.status)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </CardContent>
                  </Card>
                </div>
                {/* Announcement Section */}
                <Card className="mb-6 rounded-2xl border-border/60 shadow-sm">
                  <CardContent className="p-4 md:p-6">
                    <div className="flex items-center gap-2 mb-3">
                      <Megaphone className="w-5 h-5 text-primary" />
                      <h3 className="font-semibold text-sm md:text-base">Send Announcement to All Users</h3>
                    </div>
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <Label className="text-xs">Title</Label>
                        <Input placeholder="Announcement title..." value={annTitle} onChange={(e) => setAnnTitle(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Message (optional)</Label>
                        <Textarea placeholder="Details..." value={annMessage} onChange={(e) => setAnnMessage(e.target.value)} rows={2} />
                      </div>
                      <Button onClick={handleAnnouncement} disabled={sending} size="sm" className="gap-1">
                        {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                        {sending ? "Sending..." : "Send to All"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 md:gap-4">
                  <Link to="/admin/find-jobs">
                    <Card className="card-interactive cursor-pointer rounded-2xl border-border/60">
                      <CardContent className="p-4 md:p-6 flex items-center gap-4">
                        <Globe className="w-8 md:w-10 h-8 md:h-10 text-primary shrink-0" />
                        <div>
                          <h3 className="font-semibold text-sm md:text-base">Find Recent Jobs</h3>
                          <p className="text-xs md:text-sm text-muted-foreground">Pull 4–30 real postings from the last two weeks</p>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                  <Link to="/admin/backup">
                    <Card className="card-interactive cursor-pointer rounded-2xl border-border/60">
                      <CardContent className="p-4 md:p-6 flex items-center gap-4">
                        <DatabaseBackup className="w-8 md:w-10 h-8 md:h-10 text-primary shrink-0" />
                        <div>
                          <h3 className="font-semibold text-sm md:text-base">Backup</h3>
                          <p className="text-xs md:text-sm text-muted-foreground">Last backup: {formatBackupDate(lastBackup)}</p>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                  <Link to="/admin/post-job">
                    <Card className="card-interactive cursor-pointer rounded-2xl border-border/60">
                      <CardContent className="p-4 md:p-6 flex items-center gap-4">
                        <PlusCircle className="w-8 md:w-10 h-8 md:h-10 text-primary shrink-0" />
                        <div>
                          <h3 className="font-semibold text-sm md:text-base">Post a New Job</h3>
                          <p className="text-xs md:text-sm text-muted-foreground">Add a job listing with just a link</p>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                  <Link to="/admin/manage-jobs">
                    <Card className="card-interactive cursor-pointer rounded-2xl border-border/60">
                      <CardContent className="p-4 md:p-6 flex items-center gap-4">
                        <Settings className="w-8 md:w-10 h-8 md:h-10 text-secondary shrink-0" />
                        <div>
                          <h3 className="font-semibold text-sm md:text-base">Manage Jobs</h3>
                          <p className="text-xs md:text-sm text-muted-foreground">Edit, activate, or remove postings</p>
                        </div>
                      </CardContent>
                    </Card>
                  </Link>
                </div>
              </div>
            ) : (
              <Outlet />
            )}
</AdminApprovalGate>
          </main>
        </div>
      </div>
    </div>
  );
};

export default AdminDashboard;
