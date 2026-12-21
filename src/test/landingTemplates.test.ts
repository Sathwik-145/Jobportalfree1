import { describe, it, expect } from "vitest";
import { LANDING_TEMPLATES, NEW_LANDING_TEMPLATES, validLandingTemplate } from "@/lib/landingTemplates";

describe("landing designs", () => {
  it("keeps all older designs and adds Nova and Bento", () => {
    const ids = LANDING_TEMPLATES.map(t => t.id);
    for (const old of ["classic", "spotlight", "aurora", "midnight", "editorial", "studio", "horizon", "mosaic", "pulse", "atelier"]) expect(ids).toContain(old);
    expect(ids).toContain("nova"); expect(ids).toContain("bento");
    expect(NEW_LANDING_TEMPLATES).toEqual(["nova", "bento"]);
  });
  it("falls back to classic for unknown ids", () => { expect(validLandingTemplate("nova")).toBe("nova"); expect(validLandingTemplate("nope")).toBe("classic"); });
});
