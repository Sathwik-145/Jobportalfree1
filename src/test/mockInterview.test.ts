import { describe, it, expect } from "vitest";
import { parseQuestions, parseEvaluation, summarize } from "@/lib/mockInterview";

describe("mock interview parsing", () => {
  it("reads questions out of noisy model text and drops duplicates", () => {
    const q = parseQuestions('Sure!\n```json\n["What is a closure in JavaScript?","what is a closure in javascript?","Explain event delegation.","hi"]\n```');
    expect(q).toEqual(["What is a closure in JavaScript?", "Explain event delegation."]);
  });
  it("returns nothing for junk", () => { expect(parseQuestions("no json here")).toEqual([]); });
  it("clamps scores and trims lists", () => {
    const e = parseEvaluation('{"score": 14, "strengths": ["a","b","c","d"], "improvements": [], "better": "Do X."}');
    expect(e?.score).toBe(10); expect(e?.strengths).toHaveLength(3); expect(e?.better).toBe("Do X.");
  });
  it("rejects evaluations without a number", () => { expect(parseEvaluation('{"score":"high"}')).toBeNull(); });
  it("averages", () => {
    const ev = (score: number) => ({ question: "q", answer: "a", evaluation: { score, strengths: [], improvements: [], better: "" } });
    expect(summarize([ev(8), ev(6)]).average).toBe(7);
    expect(summarize([]).average).toBe(0);
  });
});
