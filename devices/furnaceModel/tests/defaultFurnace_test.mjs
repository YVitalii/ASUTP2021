// @vitest-environment node
import { describe, it, expect, afterEach, vi } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const defaultFurnace = require("../defaultFurnace.js");

describe("defaultFurnace", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("розкидає потужність на ±15%", () => {
    const furnace = defaultFurnace();

    expect(furnace.getT()).toBe(20);
    expect(furnace.heatCapacity).toBeUndefined();
    expect(furnace.heatLossCoefficient).toBeUndefined();
    expect(furnace.power).toBeGreaterThanOrEqual(55000 * 0.85);
    expect(furnace.power).toBeLessThanOrEqual(55000 * 1.15);
  });

  it("досягає обох меж ±15%", () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    const low = defaultFurnace();
    expect(low.power).toBeCloseTo(46750, 5);

    Math.random.mockReturnValue(1);
    const high = defaultFurnace();
    expect(high.power).toBeCloseTo(63250, 5);
  });
});
