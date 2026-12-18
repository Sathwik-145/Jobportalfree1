import { describe, it, expect } from "vitest";
import { DEFAULT_SHORTCUT_OPTIONS, SHORTCUTS, activeShortcuts, isBlockedPath, isPrefixKey, isTypingTarget, matchKeys, sanitizeShortcutOptions } from "@/lib/shortcuts";

describe("keyboard shortcuts", () => {
  it("has unique ids and no two shortcuts share the same keys", () => {
    expect(new Set(SHORTCUTS.map((s) => s.id)).size).toBe(SHORTCUTS.length);
    expect(new Set(SHORTCUTS.map((s) => s.keys.join(" "))).size).toBe(SHORTCUTS.length);
  });
  it("no single-key shortcut is also the start of a sequence", () => {
    const single = new Set(SHORTCUTS.filter((s) => s.keys.length === 1).map((s) => s.keys[0]));
    for (const s of SHORTCUTS.filter((x) => x.keys.length > 1)) expect(single.has(s.keys[0])).toBe(false);
  });
  it("every shortcut does something", () => { for (const s of SHORTCUTS) expect(!!s.to || !!s.action).toBe(true); });
  it("matches whole sequences and shows what can follow", () => {
    const all = activeShortcuts(DEFAULT_SHORTCUT_OPTIONS, true);
    expect(matchKeys(["g", "j"], all).exact?.to).toBe("/jobs");
    const g = matchKeys(["g"], all); expect(g.exact).toBeNull(); expect(g.partial.length).toBeGreaterThan(5);
    expect(matchKeys(["z"], all)).toEqual({ exact: null, partial: [] });
    expect(matchKeys(["?"], all).exact?.action).toBe("help");
    expect(isPrefixKey("g", all)).toBe(true); expect(isPrefixKey("t", all)).toBe(false);
  });
  it("hides admin shortcuts from visitors and respects the admin's switches", () => {
    const v = activeShortcuts(DEFAULT_SHORTCUT_OPTIONS, false);
    expect(v.some((s) => s.adminOnly)).toBe(false); expect(matchKeys(["a", "d"], v).exact).toBeNull();
    expect(activeShortcuts({ ...DEFAULT_SHORTCUT_OPTIONS, enabled: false }, true)).toEqual([]);
    expect(activeShortcuts({ ...DEFAULT_SHORTCUT_OPTIONS, groups: { basics: true, goto: false, admin: true } }, true).some((s) => s.group === "goto")).toBe(false);
    expect(activeShortcuts({ ...DEFAULT_SHORTCUT_OPTIONS, off: ["theme"] }, true).some((s) => s.id === "theme")).toBe(false);
  });
  it("cleans stored options", () => {
    const o = sanitizeShortcutOptions({ enabled: false, off: ["theme", "nope", 5], groups: { goto: false } });
    expect(o.enabled).toBe(false); expect(o.off).toEqual(["theme"]); expect(o.groups).toEqual({ basics: true, goto: false, admin: true });
    expect(sanitizeShortcutOptions(null)).toEqual(DEFAULT_SHORTCUT_OPTIONS);
  });
  it("never acts while typing or on exam / chat pages", () => {
    const input = document.createElement("input"), div = document.createElement("div"), ta = document.createElement("textarea");
    expect(isTypingTarget(input)).toBe(true); expect(isTypingTarget(ta)).toBe(true); expect(isTypingTarget(div)).toBe(false); expect(isTypingTarget(null)).toBe(false);
    for (const p of ["/exam-take/abc", "/exam-student/exam", "/c/sa123", "/login", "/start"]) expect(isBlockedPath(p)).toBe(true);
    for (const p of ["/", "/jobs", "/c", "/admin/features", "/exam-admin"]) expect(isBlockedPath(p)).toBe(false);
  });
});
