import { describe, it, expect, beforeEach } from "vitest";
import { clearDrafts, initialCode, initialLanguage, loadDraft, saveDraft } from "@/exam/lib/codeDrafts";
import { hasBlanks, hasText, mergeAnswers, readJson } from "@/exam/lib/answerStore";
import { isRealCode, marksFor } from "@/exam/lib/runCode";
import { LANGUAGE_TEMPLATES } from "@/exam/data/sampleData";

describe("code drafts", () => {
  beforeEach(() => localStorage.clear());
  it("keeps code per language and restores it", () => {
    saveDraft("s1", "q1", "python", "print(1)"); saveDraft("s1", "q1", "cpp", "int main(){}");
    const d = loadDraft("s1", "q1")!;
    expect(d.language).toBe("cpp"); expect(d.codeByLang.python).toBe("print(1)");
    expect(initialCode(d, undefined, "python", "T")).toBe("print(1)");
    expect(initialCode(null, { language: "python", code: "old" }, "python", "T")).toBe("old");
    expect(initialCode(null, { language: "java", code: "old" }, "python", "T")).toBe("T");
    expect(initialLanguage(d, undefined, ["python", "cpp"])).toBe("cpp"); expect(initialLanguage(null, { language: "c" }, ["python"])).toBe("python");
    clearDrafts("s1", ["q1"]); expect(loadDraft("s1", "q1")).toBeNull();
  });
  it("ignores broken saved data", () => { localStorage.setItem("codexam_code_draft_s1_q1", "{oops"); expect(loadDraft("s1", "q1")).toBeNull(); });
});
describe("answers and marks", () => {
  it("merges the browser copy with what is on screen", () => {
    expect(mergeAnswers({ a: 1, b: 2 }, { b: 3 })).toEqual({ a: 1, b: 3 }); expect(mergeAnswers(null, undefined)).toEqual({});
    localStorage.setItem("k", JSON.stringify({ a: 0 })); expect(readJson("k", {})).toEqual({ a: 0 }); expect(readJson("missing", { z: 1 })).toEqual({ z: 1 });
  });
  it("tells blank answers from real ones", () => { expect(hasText("  ")).toBe(false); expect(hasText("hi")).toBe(true); expect(hasBlanks(["", " "])).toBe(false); expect(hasBlanks(["", "x"])).toBe(true); });
  it("only counts code the student really wrote", () => {
    expect(isRealCode("", "python")).toBe(false); expect(isRealCode(LANGUAGE_TEMPLATES.python, "python")).toBe(false); expect(isRealCode("print(2)", "python")).toBe(true);
  });
  it("gives marks in proportion to tests passed", () => { expect(marksFor(3, 6, 10)).toBe(5); expect(marksFor(0, 0, 10)).toBe(0); expect(marksFor(6, 6, 10)).toBe(10); });
});
