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

  it("ставить period моделі печі", () => {
    const furnace = defaultFurnace({ period: 5 });

    expect(furnace.period).toBe(5);
    expect(furnace.model.period).toBe(5);
  });

  it("ставить maxT моделі печі", () => {
    const furnace = defaultFurnace({ maxT: 1000 });

    expect(furnace.maxT).toBe(1000);
  });
});
