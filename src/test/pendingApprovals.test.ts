import { describe, expect, it } from "vitest";
import { buildPendingItems, totalPending, visibleItems, type PendingCounts } from "@/lib/pendingApprovals";

const zero: PendingCounts = {
  registrations: { count: 0 }, linkRegistrants: { count: 0 }, quickSignups: { count: 0 },
  extensions: { count: 0 }, reevaluations: { count: 0 },
  adminLogins: { count: 0 }, messages: { count: 0 }, applications: { count: 0 },
};

describe("pendingApprovals", () => {
  it("skips empty groups", () => expect(buildPendingItems(zero)).toEqual([]));
  it("builds rows with counts, names and links", () => {
    const items = buildPendingItems({ ...zero, registrations: { count: 1, latest: "Asha" }, extensions: { count: 3 } });
    expect(items.map((i) => i.to)).toEqual(["/exam-admin/registrations", "/exam-admin/notifications"]);
    expect(items[0].title).toBe("1 registration waiting for approval");
    expect(items[0].detail).toBe("Latest: Asha");
    expect(items[1].title).toContain("3 slot / time extension requests");
    expect(totalPending(items)).toBe(4);
  });
  it("includes admin sign-ins first, and messages and applications", () => {
    const items = buildPendingItems({ ...zero, adminLogins: { count: 1 }, messages: { count: 2 }, applications: { count: 5, latest: "Frontend Intern" } });
    expect(items.map((i) => i.to)).toEqual(["/admin/controls", "/admin/applications", "/admin/messages"]);
  });
  it("hides dismissed rows until the count grows", () => {
    const items = buildPendingItems({ ...zero, messages: { count: 2 } });
    expect(visibleItems(items, { messages: 2 })).toEqual([]);
    expect(visibleItems(buildPendingItems({ ...zero, messages: { count: 3 } }), { messages: 2 })).toHaveLength(1);
  });
});
