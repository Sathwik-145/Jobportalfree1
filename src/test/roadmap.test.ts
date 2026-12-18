import { describe, it, expect } from "vitest";
import { DEFAULT_ROADMAP, buildRoadmap, clampProgress, sanitizeRoadmap, type RoadmapSettings } from "@/lib/roadmap";

const base = (over: Partial<RoadmapSettings> = {}): RoadmapSettings => ({ ...DEFAULT_ROADMAP, items: [], autoTesting: false, ...over });
describe("roadmap", () => {
  it("clamps progress", () => { expect(clampProgress(150)).toBe(100); expect(clampProgress(-4)).toBe(0); expect(clampProgress("x")).toBe(0); expect(clampProgress(42.6)).toBe(43); });
  it("cleans stored data and falls back to defaults", () => {
    expect(sanitizeRoadmap(null).items.length).toBe(DEFAULT_ROADMAP.items.length);
    const s = sanitizeRoadmap({ landingCount: 99, heading: "  ", items: [{ id: "a", title: " Hi ", status: "weird", progress: 500 }, { id: "b", title: "" }] });
    expect(s.landingCount).toBe(12); expect(s.heading).toBe(DEFAULT_ROADMAP.heading);
    expect(s.items).toHaveLength(1); expect(s.items[0]).toMatchObject({ title: "Hi", status: "planned", progress: 100 });
  });
  it("orders by status, hides hidden and launched items, shows progress only while building", () => {
    const cards = buildRoadmap(base({ items: [
      { id: "1", title: "Planned one", description: "", status: "planned", progress: 0, eta: "" },
      { id: "2", title: "Building one", description: "", status: "building", progress: 60, eta: "Jan" },
      { id: "3", title: "Done", description: "", status: "launched", progress: 100, eta: "" },
      { id: "4", title: "Secret", description: "", status: "building", progress: 10, eta: "", hidden: true },
    ] }), {});
    expect(cards.map((c) => c.title)).toEqual(["Building one", "Planned one"]);
    expect(cards[0].progress).toBe(60); expect(cards[1].progress).toBeNull();
    expect(buildRoadmap(base({ showLaunched: true, items: [{ id: "3", title: "Done", description: "", status: "launched", progress: 100, eta: "" }] }), {}).map((c) => c.title)).toEqual(["Done"]);
  });
  it("lists unpublished new features as Testing only when switched on, and drops them once published", () => {
    const off = buildRoadmap(base({ autoTesting: false }), {});
    expect(off).toHaveLength(0);
    const on = buildRoadmap(base({ autoTesting: true }), {});
    expect(on.length).toBeGreaterThan(0); expect(on.every((c) => c.status === "testing" && c.auto)).toBe(true);
    expect(on.find((c) => c.id === "auto-private-chat")).toBeTruthy();
    const after = buildRoadmap(base({ autoTesting: true }), { "private-chat": { published: true } });
    expect(after.find((c) => c.id === "auto-private-chat")).toBeUndefined();
    expect(on.find((c) => c.description.toLowerCase().includes("database script"))).toBeUndefined();
  });
});
