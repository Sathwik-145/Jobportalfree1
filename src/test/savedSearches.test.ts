import { describe, expect, it } from "vitest";
import { addSearch, removeSearch, searchLabel } from "@/lib/savedSearches";

describe("savedSearches", () => {
  it("labels searches", () => {
    expect(searchLabel({ q: "react", type: "internship", level: "all" })).toBe("react · internship");
    expect(searchLabel({ q: "", type: "all", level: "all" })).toBe("All jobs");
  });
  it("dedupes and keeps newest first", () => {
    let l = addSearch([], { q: "React", type: "all", level: "all" });
    l = addSearch(l, { q: "python", type: "all", level: "all" });
    l = addSearch(l, { q: " react ", type: "all", level: "all" });
    expect(l.map((s) => s.q)).toEqual(["React", "python"]);
  });
  it("caps at 8 and removes by id", () => {
    let l: ReturnType<typeof addSearch> = [];
    for (let i = 0; i < 12; i++) l = addSearch(l, { q: `q${i}`, type: "all", level: "all" });
    expect(l).toHaveLength(8);
    expect(removeSearch(l, l[0].id)).toHaveLength(7);
  });
});
