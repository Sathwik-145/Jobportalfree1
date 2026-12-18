import { describe, it, expect } from "vitest";
import { checkResume, extractKeywords } from "@/lib/resumeCheck";

const JD = "We need a frontend developer with React, TypeScript and SQL. Experience with REST API and version control (Git). Strong problem solving. React and TypeScript daily.";
describe("resume check", () => {
  it("finds weighted keywords and skips filler words", () => {
    const k = extractKeywords(JD).map((x) => x.word);
    expect(k).toContain("react"); expect(k).toContain("typescript"); expect(k).toContain("sql"); expect(k).toContain("rest api"); expect(k).toContain("version control");
    expect(k).not.toContain("with"); expect(k).not.toContain("strong");
    expect(k.indexOf("react")).toBeLessThan(k.indexOf("sql"));
  });
  it("scores a good resume high and lists what is missing", () => {
    const good = checkResume("Built React and TypeScript apps. Wrote SQL queries, designed a REST API, used Git for version control and solved problems daily. 3 projects, 40% faster.", JD);
    const weak = checkResume("I like cooking and football. Worked at a shop for two years.", JD);
    expect(good.score).toBeGreaterThan(weak.score); expect(good.score).toBeGreaterThanOrEqual(70);
    expect(weak.missing).toContain("react"); expect(weak.score).toBeLessThan(20);
  });
  it("handles empty input without crashing", () => {
    const r = checkResume("", ""); expect(r.score).toBe(0); expect(r.matched).toEqual([]);
  });
  it("matches simple plurals and gives tips", () => {
    const r = checkResume("I build developers tools", "developer tool needed");
    expect(r.matched).toEqual(expect.arrayContaining(["developer", "tool"]));
    expect(r.tips.length).toBeGreaterThan(0);
  });
});
