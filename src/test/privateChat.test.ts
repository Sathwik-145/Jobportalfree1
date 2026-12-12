import { describe, it, expect } from "vitest";
import { formatDuration, cleanChatName, isValidChatName, chatLink, createErrorText, parseEmails, shortLinkText, statusText } from "@/lib/privateChat";
describe("private chat helpers", () => {
  it("builds a link on its own /c/ path", () => { expect(chatLink("abc123", "https://x.dev")).toBe("https://x.dev/c/abc123"); });
  it("parses and de-duplicates emails", () => { expect(parseEmails("A@x.com, a@x.com; bad, b@y.org")).toEqual(["a@x.com", "b@y.org"]); });
  it("maps statuses to plain words", () => { expect(statusText("wrong_password")).toMatch(/not correct/); expect(statusText("zzz")).toMatch(/wrong/i); });
  it("explains a missing database script", () => { expect(createErrorText("Could not find the function public.chat_create in the schema cache")).toMatch(/upgrade-private-chat\.sql/); });
  it("cleans chat names for the link", () => { expect(cleanChatName("Priya Interview!!")).toBe("priya-interview-"); expect(isValidChatName("priya-interview")).toBe(true); expect(isValidChatName("ab")).toBe(false); expect(isValidChatName("-bad")).toBe(false); });
  it("words durations", () => { expect(formatDuration(35)).toBe("35s"); expect(formatDuration(14 * 60)).toBe("14m"); expect(formatDuration(2 * 3600 + 5 * 60)).toBe("2h 05m"); expect(formatDuration(-3)).toBe("0s"); });
  it("shows the link without https", () => { expect(shortLinkText("https://x.dev/c/ab12")).toBe("x.dev/c/ab12"); });
  it("maps create errors", () => { expect(createErrorText("bad_password")).toMatch(/6 to 72/); expect(createErrorText("name_taken")).toMatch(/already used/); expect(createErrorText("boom")).toMatch(/Could not create/); });
});
