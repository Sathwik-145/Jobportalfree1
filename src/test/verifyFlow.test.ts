import { describe, it, expect } from "vitest";
import { inboxLink, resendWait } from "@/lib/verifyFlow";

describe("verify flow helpers", () => {
  it("offers an inbox button for common providers only", () => {
    expect(inboxLink("a@gmail.com")?.label).toBe("Open Gmail");
    expect(inboxLink("a@outlook.com")?.label).toBe("Open Outlook");
    expect(inboxLink("a@hotmail.co.uk")?.label).toBe("Open Outlook");
    expect(inboxLink("a@yahoo.com")?.label).toBe("Open Yahoo Mail");
    expect(inboxLink("a@college.edu")).toBeNull(); expect(inboxLink("bad")).toBeNull();
  });
  it("counts down the resend wait", () => {
    expect(resendWait(0, 0)).toBe(60); expect(resendWait(0, 45_000)).toBe(15); expect(resendWait(0, 61_000)).toBe(0);
  });
});
