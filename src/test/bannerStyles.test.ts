import { describe, it, expect } from "vitest";
import { colorStyle, isValidColor } from "@/lib/bannerStyles";
describe("banner colours", () => {
  it("default and unknown give the original look", () => { expect(colorStyle()).toBeNull(); expect(colorStyle("default")).toBeNull(); expect(colorStyle("nope")).toBeNull(); });
  it("presets give a gradient and readable text", () => { expect(colorStyle("violet")?.background).toContain("gradient"); expect(colorStyle("gold")?.color).toBe("#1f2937"); });
  it("custom hex picks light or dark text", () => { expect(colorStyle("#ffffff")?.color).toBe("#1f2937"); expect(colorStyle("#000000")?.color).toBe("#fff"); });
  it("validates colours", () => { expect(isValidColor("#12abEF")).toBe(true); expect(isValidColor("url(x)")).toBe(false); expect(isValidColor("red")).toBe(true); });
});
