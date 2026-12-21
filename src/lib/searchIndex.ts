/** Everything the Ctrl+K search can open. Admin pages only show for admins (sub-admins only see what they have permission for). */
export type SearchEntry = { label: string; to: string; group: string; keywords?: string; admin?: boolean; perm?: string | null };

const P = (label: string, to: string, keywords = ""): SearchEntry => ({ label, to, group: "Pages", keywords });
export const PUBLIC_PAGES: SearchEntry[] = [
  P("Home", "/", "landing start"), P("Browse jobs", "/jobs", "openings search vacancies"), P("Saved jobs", "/saved-jobs", "shortlist bookmarks"),
  P("My applications", "/my-applications", "applied status track"), P("Job alerts", "/job-alerts", "email notify"),
  P("Skill assessments", "/assessments", "tests practice exam free"), P("Interview prep", "/interview-prep", "questions tips"),
  P("Mock interviews", "/mock-interviews", "practice ai interview"), P("Resume builder", "/resume-builder", "cv pdf"), P("Resume templates", "/resume-templates", "cv download"),
  P("Resume keyword check", "/resume-check", "ats match keywords"), P("Daily practice", "/daily-practice", "quiz streak questions"),
  P("Certifications", "/certifications", "courses free"), P("JobBot AI chat", "/chat", "assistant ask"), P("Private chat", "/chats", "create chat password"),
  P("Chat home", "/c", "private chat channels"), P("Roadmap", "/roadmap", "building coming soon"), P("Contact us", "/contact", "help support message"),
  P("CodeXam exam login", "/exam-login", "student exam sign in"), P("Quick start an exam", "/start", "begin test"), P("Exam registration", "/exam-register", "sign up student"),
  P("Sign in", "/login", "log in account"), P("Create account", "/register", "sign up join"),
];

const A = (group: string, label: string, to: string, perm: string | null = null, keywords = "", adminOnly = false): SearchEntry => ({ label, to, group: `Admin · ${group}`, keywords, perm, admin: adminOnly || perm === null });
export const ADMIN_PAGES: SearchEntry[] = [
  A("Jobs", "Post a job", "/admin/post-job", "can_manage_jobs", "new vacancy add"), A("Jobs", "Find jobs", "/admin/find-jobs", "can_manage_jobs", "import search"),
  A("Jobs", "Bulk import", "/admin/bulk-import", "can_manage_jobs", "csv upload"), A("Jobs", "Manage jobs", "/admin/manage-jobs", "can_manage_jobs", "edit delete posts"),
  A("Candidates", "Applications", "/admin/applications", "can_view_applications", "applicants"), A("Candidates", "Tracking", "/admin/tracking", "can_view_applications", "kanban pipeline"),
  A("Candidates", "Users", "/admin/users", "can_view_users", "people accounts", true), A("Candidates", "New sign-ups", "/admin/signups", null, "registrations approve"),
  A("Candidates", "Job alerts (admin)", "/admin/job-alerts", null, "subscribers"), A("Candidates", "Analytics", "/admin/analytics", "can_view_analytics", "charts visits"),
  A("Messages & mail", "Messages", "/admin/messages", "can_view_messages", "inbox contact"), A("Messages & mail", "Private chats", "/admin/chats", null, "watch live controls lock"),
  A("Messages & mail", "Send mail", "/admin/mail", null, "email templates compose"), A("Messages & mail", "Festival mails", "/admin/festival-mails", null, "greetings"),
  A("Website", "Feature releases", "/admin/features", null, "publish unpublish new features"), A("Website", "Keyboard shortcuts", "/admin/shortcuts", null, "keys hotkeys"),
  A("Website", "Roadmap (We’re building)", "/admin/roadmap", null, "coming soon landing"), A("Website", "Landing page", "/admin/landing", null, "home hero"),
  A("Website", "Theme", "/admin/theme", null, "colors dark light"), A("Website", "Festivals", "/admin/festivals", null, "countdown holidays"),
  A("Website", "Headlines", "/admin/headlines", "can_manage_headlines", "ticker news"), A("Website", "Banners", "/admin/promo-banners", "can_manage_banners", "promo"),
  A("Website", "Resume templates (admin)", "/admin/templates", "can_manage_templates", "cv"),
  A("Learning", "Assessments (admin)", "/admin/assessments", null, "tests"), A("Learning", "Important concepts", "/admin/concepts", null, "notes revision"),
  A("Security", "Admin controls", "/admin/controls", null, "approval sign in alerts"), A("Security", "Rate limits", "/admin/rate-limits", null, "blocked too many attempts reset limit exempt"), A("Security", "Admin password", "/admin/security", null, "change"),
  A("Security", "Sub-admins", "/admin/sub-admins", null, "team permissions"), A("Security", "Backup", "/admin/backup", null, "export database"),
  A("Overview", "Admin dashboard", "/admin", null, "overview home"),
];

const X = (group: string, label: string, to: string, keywords = ""): SearchEntry => ({ label, to, group: `CodeXam · ${group}`, keywords, admin: true, perm: null });
export const EXAM_ADMIN_PAGES: SearchEntry[] = [
  X("Overview", "Exam settings", "/exam-admin/settings", "portal settings email alerts templates sender results sign-ups branding monitoring"),
  X("Overview", "Exam dashboard", "/exam-admin", "overview"),
  X("Build exams", "Tests & schedules", "/exam-admin/tests", "create test schedule allocate quick allocation sql mcq random"), X("Build exams", "Quick allocation", "/exam-admin/quick-allocate", "give test to email student credentials mail random mcq sql start buffer"), X("Build exams", "Coding questions", "/exam-admin/questions", "programming"),
  X("Build exams", "MCQs", "/exam-admin/mcqs", "multiple choice"), X("Build exams", "Fill-in-blanks", "/exam-admin/fib", "fib"), X("Build exams", "Writing", "/exam-admin/writing", "essay"),
  X("Students", "Students", "/exam-admin/students", "credentials passwords access"), X("Students", "Leaderboard", "/exam-admin/leaderboard", "ranks"),
  X("Sign-ups", "Registrations", "/exam-admin/registrations", "approve"), X("Sign-ups", "Registration links", "/exam-admin/registration-links", "invite"),
  X("Sign-ups", "Link registrants", "/exam-admin/link-registrants"), X("Sign-ups", "Quick sign-ups", "/exam-admin/quick-registrations"),
  X("Monitor", "Live proctoring", "/exam-admin/proctoring", "camera cheating"), X("Monitor", "Recordings", "/exam-admin/recordings", "video"), X("Monitor", "Notifications", "/exam-admin/notifications", "extension requests"),
  X("Results", "Reports", "/exam-admin/reports", "scores results export"), X("Results", "Exam analytics", "/exam-admin/analytics", "charts"),
  X("Results", "Re-evaluations", "/exam-admin/reevaluations", "recheck"), X("Results", "Feedback", "/exam-admin/feedback", "complaints"),
];

export type SearchWho = { isAdmin: boolean; perms: Record<string, boolean> | null; isSubadmin?: boolean };
/** The entries this person may see. */
export function visibleEntries(w: SearchWho): SearchEntry[] {
  const adminPages = ADMIN_PAGES.filter((e) => w.isAdmin || (!e.admin && (!e.perm || !!w.perms?.[e.perm]) && !!w.isSubadmin));
  return [...PUBLIC_PAGES, ...adminPages, ...(w.isAdmin ? EXAM_ADMIN_PAGES : [])];
}
/** Every word typed must appear somewhere; label matches rank first. */
export function filterEntries(list: SearchEntry[], q: string, limit = 14): SearchEntry[] {
  const t = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (!t.length) return list.slice(0, limit);
  const scored: { e: SearchEntry; s: number; i: number }[] = [];
  list.forEach((e, i) => {
    const label = e.label.toLowerCase(), all = `${label} ${e.group} ${e.keywords || ""}`.toLowerCase();
    if (!t.every((w) => all.includes(w))) return;
    const phrase = t.join(" ");
    scored.push({ e, i, s: label.startsWith(phrase) ? 0 : label.includes(phrase) ? 1 : t.every((w) => label.includes(w)) ? 2 : 3 });
  });
  return scored.sort((a, b) => a.s - b.s || a.i - b.i).slice(0, limit).map((x) => x.e);
}
/** Pages where the search must not open: exams in progress and the chat room. */
export const SEARCH_BLOCKED = ["/exam-take", "/exam-student/exam", "/exam-instructions", "/exam-permissions", "/c/"];
export const isSearchBlocked = (path: string) => SEARCH_BLOCKED.some((p) => path.startsWith(p));
/** Strips characters that would break a PostgREST filter. */
export const safeTerm = (q: string) => q.replace(/[,()%*\\:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
