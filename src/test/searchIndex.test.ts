import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { ADMIN_PAGES, EXAM_ADMIN_PAGES, PUBLIC_PAGES, filterEntries, isSearchBlocked, safeTerm, visibleEntries } from "@/lib/searchIndex";

const tree = readFileSync("src/routeTree.gen.ts", "utf8");
const routePaths = new Set([...tree.matchAll(/fullPath: '([^']+)'/g)].map((m) => m[1].replace(/\/$/, "") || "/"));
describe("search index", () => {
  it("every page in the index is a real route", () => {
    for (const e of [...PUBLIC_PAGES, ...ADMIN_PAGES, ...EXAM_ADMIN_PAGES]) expect(routePaths.has(e.to), `${e.label} → ${e.to}`).toBe(true);
  });
  it("typing “exam settings” finds the CodeXam exam settings page first", () => {
    const all = visibleEntries({ isAdmin: true, perms: null });
    expect(filterEntries(all, "exam settings")[0].to).toBe("/exam-admin/settings");
    expect(filterEntries(all, "settings exam")[0].to).toBe("/exam-admin/settings");
    expect(filterEntries(all, "allocate").some((e) => e.to === "/exam-admin/tests")).toBe(true);
  });
  it("visitors never see admin or CodeXam admin pages", () => {
    const v = visibleEntries({ isAdmin: false, perms: null });
    expect(v.some((e) => e.group.startsWith("Admin") || e.group.startsWith("CodeXam"))).toBe(false);
    expect(filterEntries(v, "exam settings").some((e) => e.to.startsWith("/exam-admin"))).toBe(false);
  });
  it("sub-admins only see pages they have permission for", () => {
    const s = visibleEntries({ isAdmin: false, isSubadmin: true, perms: { can_manage_jobs: true } });
    expect(s.some((e) => e.to === "/admin/manage-jobs")).toBe(true);
    expect(s.some((e) => e.to === "/admin/mail")).toBe(false);
    expect(s.some((e) => e.to === "/admin/analytics")).toBe(false);
  });
  it("blocks the search on exam and chat room pages and cleans filter text", () => {
    expect(isSearchBlocked("/exam-take/1")).toBe(true); expect(isSearchBlocked("/c/room")).toBe(true); expect(isSearchBlocked("/c")).toBe(false); expect(isSearchBlocked("/")).toBe(false);
    expect(safeTerm("a,b(c)%*")).toBe("a b c");
  });
});
