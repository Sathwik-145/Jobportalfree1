import { describe, it, expect } from "vitest";
import { profileStrength } from "@/lib/profileStrength";
describe("profile strength", () => {
  it("is 0 for an empty profile and lists biggest wins first", () => {
    const r = profileStrength({});
    expect(r.score).toBe(0); expect(r.todo[0]).toMatch(/skills|resume/i);
  });
  it("reaches 100 when everything is filled", () => {
    const r = profileStrength({ full_name: "A", phone: "1", college: "X", degree: "BTech", skills: "a,b,c,d,e", bio: "x".repeat(45), location: "Hyd", github_url: "g", hasResume: true });
    expect(r.score).toBe(100); expect(r.todo).toHaveLength(0);
  });
});
