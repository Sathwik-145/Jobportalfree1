import { describe, expect, it } from "vitest";
import { rankSimilar } from "@/lib/similarJobs";

const base = { id: "a", company: "Acme", location: "Pune", job_type: "Internship", skills_required: ["React", "TypeScript"] };

describe("rankSimilar", () => {
  it("excludes the job itself and zero-score jobs", () => {
    const out = rankSimilar(base, [base, { id: "x", company: "Z", location: "Delhi", job_type: "Full-time", skills_required: ["Go"] }]);
    expect(out).toEqual([]);
  });
  it("ranks shared skills above type/location, using skill aliases", () => {
    const skills = { id: "s", skills_required: ["reactjs", "ts"], job_type: "Full-time" };
    const type = { id: "t", skills_required: [], job_type: "internship", location: "pune" };
    expect(rankSimilar(base, [type, skills]).map((j) => j.id)).toEqual(["s", "t"]);
  });
  it("respects the limit", () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ id: `j${i}`, job_type: "Internship" }));
    expect(rankSimilar(base, many, 3)).toHaveLength(3);
  });
});
