/** Things that are waiting for an admin decision, shown in the header bell. */
export interface PendingItem { key: string; title: string; detail: string; count: number; to: string }

export interface PendingCounts {
  registrations: { count: number; latest?: string };
  linkRegistrants: { count: number; latest?: string };
  quickSignups: { count: number; latest?: string };
  extensions: { count: number; latest?: string };
  reevaluations: { count: number; latest?: string };
  adminLogins: { count: number; latest?: string };
  messages: { count: number; latest?: string };
  applications: { count: number; latest?: string };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Turns raw counts into bell rows (empty groups are skipped). */
export function buildPendingItems(c: PendingCounts): PendingItem[] {
  const rows: Array<[keyof PendingCounts, string, string, string, string]> = [
    ["adminLogins", "admin sign-in request", "admin sign-in requests", "waiting for approval", "/admin/controls"],
    ["registrations", "registration", "registrations", "waiting for approval", "/exam-admin/registrations"],
    ["linkRegistrants", "link registrant", "link registrants", "waiting for approval", "/exam-admin/link-registrants"],
    ["quickSignups", "quick sign-up", "quick sign-ups", "waiting for approval", "/exam-admin/quick-registrations"],
    ["extensions", "slot / time extension request", "slot / time extension requests", "waiting for a decision", "/exam-admin/notifications"],
    ["reevaluations", "re-evaluation request", "re-evaluation requests", "waiting for a decision", "/exam-admin/reevaluations"],
    ["applications", "new job application", "new job applications", "waiting for review", "/admin/applications"],
    ["messages", "unread message", "unread messages", "from users", "/admin/messages"],
  ];
  return rows
    .filter(([k]) => c[k].count > 0)
    .map(([k, one, many, tail, to]) => ({
      key: k,
      title: `${c[k].count} ${plural(c[k].count, one, many)} ${tail}`,
      detail: c[k].latest ? `Latest: ${c[k].latest}` : "Tap to review",
      count: c[k].count,
      to,
    }));
}

export const totalPending = (items: PendingItem[]) => items.reduce((n, i) => n + i.count, 0);

/** Dismissed rows stay hidden until more requests arrive than were dismissed. */
export type Dismissed = Record<string, number>;
export const visibleItems = (items: PendingItem[], dismissed: Dismissed) => items.filter((i) => i.count > (dismissed[i.key] ?? 0));
