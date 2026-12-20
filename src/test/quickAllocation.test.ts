import { describe, it, expect } from "vitest";
import { parsePeople, resolveWindow, isMcqOnly, pickRandomMcqExam, nameFromEmail, allocatable } from "@/exam/lib/quickAllocation";

describe("quick allocation rules", () => {
  it("parses emails from commas, lines and 'Name <mail>' and drops duplicates / bad ones", () => {
    const r = parsePeople("Priya Rao <Priya@x.com>, ravi.kumar@y.com;\nsam@z.com\npriya@x.com, nope, a@b");
    expect(r.people.map(p => p.email)).toEqual(["priya@x.com", "ravi.kumar@y.com", "sam@z.com"]);
    expect(r.people[0].name).toBe("Priya Rao"); expect(r.people[1].name).toBe("Ravi Kumar");
    expect(r.invalid).toEqual(["nope", "a@b"]);
  });
  it("names fall back to something readable", () => { expect(nameFromEmail("john_doe99@x.com")).toBe("John Doe"); expect(nameFromEmail("123@x.com")).toBe("Student"); });
  it("blank start means now, blank buffer means 30 minutes", () => {
    const now = Date.UTC(2026, 11, 20, 10, 0);
    const w = resolveWindow({ now });
    expect(w.startIso).toBe(new Date(now).toISOString()); expect(w.buffer).toBe(30); expect(w.endIso).toBe(new Date(now + 30 * 60000).toISOString()); expect(w.startsNow).toBe(true);
    expect(resolveWindow({ now, bufferMinutes: "" }).buffer).toBe(30); expect(resolveWindow({ now, bufferMinutes: 2 }).buffer).toBe(30);
  });
  it("uses the chosen start and buffer", () => {
    const now = Date.UTC(2026, 11, 20, 10, 0); const later = new Date(now + 3 * 3600000).toISOString();
    const w = resolveWindow({ now, startIso: later, bufferMinutes: 45 });
    expect(w.startIso).toBe(later); expect(w.buffer).toBe(45); expect(w.endIso).toBe(new Date(now + 3 * 3600000 + 45 * 60000).toISOString()); expect(w.startsNow).toBe(false);
    expect(resolveWindow({ now, startIso: "garbage" }).startIso).toBe(new Date(now).toISOString());
  });
  it("picks only published MCQ-only tests for the random MCQ button", () => {
    const exams = [
      { id: "a", status: "active", mcq_ids: [1, 2], question_ids: [], writing_ids: [], fib_ids: [] },
      { id: "b", status: "active", mcq_ids: [1], question_ids: [1] },
      { id: "c", status: "draft", mcq_ids: [1] },
      { id: "d", status: "scheduled", mcqIds: [1, 2, 3], questionIds: [] },
      { id: "e", status: "active", mcq_ids: [] },
    ];
    expect(isMcqOnly(exams[1])).toBe(false);
    expect(pickRandomMcqExam(exams, () => 0)!.id).toBe("a"); expect(pickRandomMcqExam(exams, () => 0.99)!.id).toBe("d");
    expect(pickRandomMcqExam([exams[1], exams[2]])).toBeNull();
    expect(allocatable(exams[2])).toBe(false); expect(allocatable(exams[1])).toBe(true); expect(allocatable(exams[4])).toBe(false);
  });
});

import { buildSqlPack } from "@/exam/data/sqlPack";
describe("SQL test pack", () => {
  it("has three MCQ-only tests with valid questions", () => {
    const { exams, mcqs } = buildSqlPack();
    expect(exams).toHaveLength(3); expect(mcqs).toHaveLength(30);
    for (const e of exams) expect(isMcqOnly(e)).toBe(true);
    for (const m of mcqs) { expect(m.options).toHaveLength(4); expect(m.correctIndex).toBeGreaterThanOrEqual(0); expect(m.correctIndex).toBeLessThan(4); }
    expect(new Set(mcqs.map(m => m.id)).size).toBe(30);
  });
});
