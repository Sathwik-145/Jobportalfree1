import { describe, it, expect } from "vitest";
import { chatLink, createErrorText, parseEmails, statusText } from "@/lib/privateChat";
describe("private chat helpers", () => {
  it("builds a link on its own /c/ path", () => { expect(chatLink("abc123", "https://x.dev")).toBe("https://x.dev/c/abc123"); });
  it("parses and de-duplicates emails", () => { expect(parseEmails("A@x.com, a@x.com; bad, b@y.org")).toEqual(["a@x.com", "b@y.org"]); });
  it("maps statuses to plain words", () => { expect(statusText("wrong_password")).toMatch(/not correct/); expect(statusText("zzz")).toMatch(/wrong/i); });
  it("maps create errors", () => { expect(createErrorText("bad_password")).toMatch(/6 to 72/); expect(createErrorText("boom")).toMatch(/Could not create/); });
});
