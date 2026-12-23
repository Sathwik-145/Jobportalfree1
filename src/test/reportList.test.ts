import { describe, it, expect } from "vitest";
import { liveState, provisionalFromLive, sortReports } from "@/exam/lib/reportList";
import { missingCoding, summarize } from "@/exam/lib/resultReport";

const rows = [{ n: "Bea", t: "2026-12-20T10:00:00Z", s: 50 }, { n: "Al", t: "2026-12-22T09:00:00Z", s: 80 }, { n: "Cy", t: "2026-12-21T09:00:00Z", s: 20 }];
const sorted = (m: any) => sortReports(rows, m, r => r.t, r => r.s, r => r.n).map(r => r.n);
describe("report ordering", () => {
  it("puts the newest first by default and supports the other orders", () => {
    expect(sorted("newest")).toEqual(["Al", "Cy", "Bea"]); expect(sorted("oldest")).toEqual(["Bea", "Cy", "Al"]);
    expect(sorted("name")).toEqual(["Al", "Bea", "Cy"]); expect(sorted("high")).toEqual(["Al", "Bea", "Cy"]); expect(sorted("low")).toEqual(["Cy", "Bea", "Al"]);
  });
});
describe("started but not submitted", () => {
  const exam = { id: "e1", mcqIds: ["m1", "m2"], writingIds: [], fibIds: ["f1"], questionIds: ["q1", "q2"] };
  const mcqs = [{ id: "m1", correctIndex: 2, marks: 2 }, { id: "m2", correctIndex: 0, marks: 1 }];
  const fibs = [{ id: "f1", sentence: "A ___ B", answers: ["x"], marks: 3 }];
  it("scores the answers received so far", () => {
    const live = { studentId: "s1", examId: "e1", lastSeen: "2026-12-22T09:00:00Z", answers: { mcq: { m1: 2, m2: 3, other: 1 }, writing: {}, fib: { f1: ["x"] } } };
    const p = provisionalFromLive(live, exam, mcqs, [], fibs);
    expect(p.mcqSubs.map(x => [x.mcqId, x.marksAwarded])).toEqual([["m1", 2], ["m2", 0]]);
    expect(p.fibSubs[0].marksAwarded).toBe(3);
  });
  it("labels live, idle, offline and finished sessions", () => {
    const now = Date.parse("2026-12-22T10:00:00Z");
    expect(liveState("2026-12-22T09:59:30Z", false, now)).toBe("live"); expect(liveState("2026-12-22T09:50:00Z", false, now)).toBe("idle");
    expect(liveState("2026-12-22T08:00:00Z", false, now)).toBe("offline"); expect(liveState("2026-12-22T08:00:00Z", true, now)).toBe("done");
  });
});
describe("coding not submitted", () => {
  it("counts unsubmitted coding questions as zero out of full marks", () => {
    const r: any = { student: {}, exam: { questionIds: ["q1", "q2", "q3"] }, questions: [{ id: "q1", title: "A", maxMarks: 10 }, { id: "q2", title: "B", maxMarks: 20 }], codingSubs: [{ questionId: "q1", marks: 7, maxMarks: 10 }], mcqSubs: [], mcqs: [] };
    expect(missingCoding(r).map(q => [q.questionId, q.title, q.maxMarks])).toEqual([["q2", "B", 20], ["q3", "q3", 10]]);
    const s = summarize(r);
    expect(s.codingM).toBe(7); expect(s.codingX).toBe(40); expect(s.codingMissing).toBe(2); expect(s.total).toBe(7); expect(s.max).toBe(40);
  });
  it("changes nothing when every coding question was submitted", () => {
    const r: any = { student: {}, exam: { questionIds: ["q1"] }, codingSubs: [{ questionId: "q1", marks: 4, maxMarks: 10 }] };
    expect(missingCoding(r)).toEqual([]); expect(summarize(r).max).toBe(10);
  });
});
