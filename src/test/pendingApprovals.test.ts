import { describe, expect, it } from "vitest";
import { buildPendingItems, totalPending, type PendingCounts } from "@/lib/pendingApprovals";

const zero: PendingCounts = {
  registrations: { count: 0 }, linkRegistrants: { count: 0 }, quickSignups: { count: 0 },
  extensions: { count: 0 }, reevaluations: { count: 0 },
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
});
