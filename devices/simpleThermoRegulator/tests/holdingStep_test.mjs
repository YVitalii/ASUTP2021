// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const HoldingStep = require("../HoldingStep.js");

function makeRegulator(overrides = {}) {
  const points = [];
  const { processValue, ...rest } = overrides;
  const regulator = {
    pv: processValue !== undefined ? processValue : 0,
    get processValue() {
      return this.pv;
    },
    set processValue(value) {
      this.pv = value;
    },
    stopped: false,
    points,
    _setPoint: 0,
    get setPoint() {
      return this._setPoint;
    },
    set setPoint(value) {
      this._setPoint = value;
      points.push(value);
    },
    start() {},
    stop() {
      this.stopped = true;
    },
    ...rest,
  };
  return regulator;
}

function tickUntilDone(step, limit = 20) {
  let last;
  for (let i = 0; i < limit && step.state === "going"; i++) {
    last = step.calculate();
  }
  return last;
}

describe("HoldingStep", () => {
  it("наслідує термокрок і має час витримки Y", () => {
    const regulator = makeRegulator();
    const step = new HoldingStep({ regulator, period: 60 });

    expect(step).toBeInstanceOf(
      require("../ClassThermoStep.js"),
    );
    expect(step.Y).toBe(0);
    expect(step.state).toBe("waiting");
    expect(step.regs.dT).toEqual({ min: null, max: null });
  });

  it("без регулятора start завершується помилкою", () => {
    const step = new HoldingStep({});
    expect(() => step.start({ tT: 100, Y: 1 })).toThrow(/Regulator not defined/);
    expect(step.state).toBe("error");
  });

  it("тримає уставку tT і завершується після Y хвилин", () => {
    const regulator = makeRegulator({ pv: 100 });
    const step = new HoldingStep({
      regulator,
      period: 60,
      regs: { dT: { min: -2, max: 5 } },
    });

    step.start({ tT: 100, Y: 2 });
    expect(step.state).toBe("going");
    expect(step.setPoint).toBe(100);

    const ok = tickUntilDone(step);

    expect(ok).toBe(true);
    expect(step.state).toBe("finish");
    expect(step.timer).toBe(120000);
    expect(regulator.points).toEqual([100]);
  });

  it("кидає Low temperature, коли PV нижче tT + dT.min", () => {
    const regulator = makeRegulator({ pv: 97 });
    const step = new HoldingStep({
      regulator,
      period: 60,
      regs: { dT: { min: -2, max: 5 } },
    });

    step.start({ tT: 100, Y: 10 });
    expect(() => step.calculate()).toThrow(
      "Low temperature: currentT=97 < 98 [tT=100; dT.min=-2]",
    );
    expect(step.state).toBe("error");
  });

  it("не контролює низ, коли dT.min = null", () => {
    const regulator = makeRegulator({ pv: 50 });
    const step = new HoldingStep({ regulator, period: 60 });

    step.start({ tT: 100, Y: 1 });
    step.regs.dT.min = null;

    const ok = step.calculate();

    expect(ok).toBe(true);
    expect(step.state).toBe("finish");
    expect(step.PV).toBe(50);
  });

  it("не перезаписує setPoint, якщо він вже дорівнює tT", () => {
    const regulator = makeRegulator({ pv: 100 });
    regulator.setPoint = 100;
    const step = new HoldingStep({ regulator, period: 60 });

    step.start({ tT: 100, Y: 1 });

    expect(regulator.points).toEqual([100]);
    expect(step.setPoint).toBe(0);
  });

  it("відхиляє від'ємний Y", () => {
    const regulator = makeRegulator({ pv: 100 });
    const step = new HoldingStep({ regulator });

    expect(() => step.start({ tT: 100, Y: -1 })).toThrow(
      "Y must be a finite number >= 0",
    );
    expect(step.state).toBe("error");
  });
});
