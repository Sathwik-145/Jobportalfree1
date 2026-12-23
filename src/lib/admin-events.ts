export const ADMIN_EVENTS = {
  exam_started: { title: 'started a test', where: '/exam-admin/reports' },
  test_submitted: { title: 'submitted a test', where: '/exam-admin/reports' },
  registration: { title: 'registered for an assessment', where: '/exam-admin/registrations' },
  link_registration: { title: 'registered through a registration link', where: '/exam-admin/link-registrants' },
  quick_signup: { title: 'signed up through Quick Start', where: '/exam-admin/quick-registrations' },
  user_registered: { title: 'created a job portal account', where: '/admin/users' },
  user_login: { title: 'signed in to the job portal', where: '/admin/users' },
  job_application: { title: 'applied for a job', where: '/admin/applications' },
  user_message: { title: 'sent a message to the admin', where: '/admin/messages' },
  admin_login: { title: 'signed in to the admin panel', where: '/admin/controls' },
  rate_limited: { title: 'hit a rate limit', where: '/admin/rate-limits' },
  verify_mail_failed: { title: "couldn't be sent a verification email", where: '/admin/users' },
  reevaluation: { title: 'requested result reevaluation', where: '/exam-admin/reevaluations' },
} as const;
export type AdminEvent = keyof typeof ADMIN_EVENTS;
export const adminEventEnabled = (prefs: Record<string, boolean>, event: AdminEvent) => prefs.all !== false && prefs[event] !== false;
/** In-app alert feed: every alert is listed in the admin Notifications tab, whether or not its mail switch is on. */
export const FEED_PREFIX = 'admin_feed:';
export async function recordFeed(db: any, o: { event: AdminEvent; who: string; email?: string; details?: string; dedupe: string }) {
  try {
    const ev = ADMIN_EVENTS[o.event];
    const at = new Date().toISOString();
    await db.from('codexam_settings').insert({
      key: `${FEED_PREFIX}${o.event}:${o.dedupe}`.slice(0, 240),
      value: { event: o.event, title: ev.title, where: ev.where, who: o.who || 'Someone', email: o.email || '', details: o.details || '', at },
      updated_at: at,
    });
  } catch { /* the feed is a bonus; never block the alert */ }
}
