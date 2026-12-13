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

import { checkAttachment, formatBytes, isAllowedGif, linkify, mergeMessages, exportText, type ChatMessage } from "@/lib/privateChat";
describe("chat attachments and helpers", () => {
  it("accepts images and PDFs, rejects other types and big PDFs/GIFs", () => {
    expect(checkAttachment("image/png", 8_000_000)).toBe("");
    expect(checkAttachment("application/pdf", 1_000_000)).toBe("");
    expect(checkAttachment("application/pdf", 3_000_000)).not.toBe("");
    expect(checkAttachment("image/gif", 3_000_000)).not.toBe("");
    expect(checkAttachment("application/zip", 10)).not.toBe("");
    expect(checkAttachment("text/html", 10)).not.toBe("");
  });
  it("only allows GIPHY https links", () => {
    expect(isAllowedGif("https://media2.giphy.com/media/abc123/200.gif")).toBe(true);
    expect(isAllowedGif("https://i.giphy.com/abc.gif")).toBe(true);
    expect(isAllowedGif("http://media.giphy.com/a.gif")).toBe(false);
    expect(isAllowedGif("https://evil.com/media.giphy.com/a.gif")).toBe(false);
    expect(isAllowedGif("https://media.giphy.com.evil.com/a.gif")).toBe(false);
  });
  it("formats sizes", () => { expect(formatBytes(500)).toBe("500 B"); expect(formatBytes(2048)).toBe("2 KB"); expect(formatBytes(2_621_440)).toBe("2.5 MB"); });
  it("linkify finds only http(s) links and keeps trailing punctuation out", () => {
    const p = linkify("see https://a.com/x, and javascript:alert(1) ok");
    expect(p.filter((x) => x.href).map((x) => x.href)).toEqual(["https://a.com/x"]);
    expect(p.map((x) => x.text).join("")).toBe("see https://a.com/x, and javascript:alert(1) ok");
  });
  const m = (id: number, extra: Partial<ChatMessage> = {}): ChatMessage => ({ id, name: "A", email: "a@x.com", body: "hi" + id, at: "2026-01-01T00:00:00Z", ...extra });
  it("merges new and changed messages in id order without duplicates", () => {
    const list = [m(1), m(2)];
    const out = mergeMessages(list, [m(3)], [m(1, { reactions: { "👍": ["b@x.com"] } })]);
    expect(out.map((x) => x.id)).toEqual([1, 2, 3]);
    expect(out[0].reactions?.["👍"]).toHaveLength(1);
    expect(mergeMessages(list)).toBe(list);
  });
  it("exports a readable text copy", () => {
    const t = exportText("team", [m(1), m(2, { kind: "file", attachment: { name: "cv.pdf" }, body: "" }), m(3, { deleted: true })]);
    expect(t).toContain("team"); expect(t).toContain("[PDF cv.pdf]"); expect(t).toContain("(message deleted)");
  });
});

import { lastSeenText } from "@/lib/privateChat";
describe("last seen text", () => {
  const now = new Date(2026, 11, 13, 15, 0);
  it("says Online when online", () => expect(lastSeenText(null, true, now)).toBe("Online"));
  it("handles never opened", () => expect(lastSeenText(null, false, now)).toBe("Not opened yet"));
  it("says today / yesterday / a full date", () => {
    expect(lastSeenText(new Date(2026, 11, 13, 9, 5).toISOString(), false, now)).toMatch(/^Last seen today at /);
    expect(lastSeenText(new Date(2026, 11, 12, 21, 0).toISOString(), false, now)).toMatch(/^Last seen yesterday at /);
    expect(lastSeenText(new Date(2026, 10, 2, 8, 0).toISOString(), false, now)).toMatch(/^Last seen .*2026 at /);
  });
});

import { CHAT_OPTION_DEFAULTS, CHAT_OPTION_GROUPS } from "@/lib/privateChat";
describe("chat admin switches", () => {
  it("every switch in the admin list has a default and is on by default", () => {
    const keys = CHAT_OPTION_GROUPS.flatMap((g) => g.items.map((i) => i.key));
    expect(new Set(keys).size).toBe(keys.length);
    for (const k of keys) expect(CHAT_OPTION_DEFAULTS[k]).toBe(true);
    expect(Object.keys(CHAT_OPTION_DEFAULTS).filter((k) => k !== "lock_minutes").sort()).toEqual([...keys].sort());
  });
  it("explains disabled and owner errors", () => { expect(statusText("disabled")).toMatch(/admin/i); expect(statusText("not_owner")).toMatch(/made this chat/); });
});

import { clampLockMinutes, isIdleTooLong, slugFromInput, splitMentions } from "@/lib/privateChat";
describe("auto-lock and chat home helpers", () => {
  it("clamps lock minutes to 1-240 and falls back to 3", () => { expect(clampLockMinutes(0)).toBe(1); expect(clampLockMinutes(999)).toBe(240); expect(clampLockMinutes("7")).toBe(7); expect(clampLockMinutes("x")).toBe(3); });
  it("knows when a chat has been idle too long", () => { expect(isIdleTooLong(0, 119_000, 2)).toBe(false); expect(isIdleTooLong(0, 120_000, 2)).toBe(true); expect(isIdleTooLong(0, 9e9, 0)).toBe(false); });
  it("reads a chat name from a link or text", () => { expect(slugFromInput("https://site.dev/c/sa123")).toBe("sa123"); expect(slugFromInput("  My Chat ")).toBe("my-chat"); });
  it("finds @mentions and marks the reader's own", () => {
    const p = splitMentions("hi @Priya and @bob!", "Priya Sharma");
    expect(p.filter((x) => x.mention).map((x) => [x.text, x.mine])).toEqual([["@Priya", true], ["@bob", false]]);
    expect(p.map((x) => x.text).join("")).toBe("hi @Priya and @bob!");
  });
});
