// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const HeatingStep = require("../HeatingStep.js");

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
    async calculate() {},
    async getPV() {
      return this.pv;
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

describe("HeatingStep", () => {
  it("створюється без regs і зберігає регулятор", () => {
    const regulator = makeRegulator();
    const step = new HeatingStep({ regulator, period: 60 });

    expect(step.regulator).toBe(regulator);
    expect(step.state).toBe("waiting");
    expect(step.regs.tT).toBe(0);
    expect(step.regs.dT).toEqual({ min: null, max: null });
    expect(step.period).toBe(60);
  });

  it("доповнює частковий dT межею за замовчуванням", () => {
    const regulator = makeRegulator();
    const onlyMin = new HeatingStep({
      regulator,
      regs: { dT: { min: -2 } },
    });
    const onlyMax = new HeatingStep({
      regulator,
      regs: { dT: { max: 4 } },
    });

    expect(onlyMin.regs.dT).toEqual({ min: -2, max: null });
    expect(onlyMax.regs.dT).toEqual({ min: null, max: 4 });
  });

  it("без регулятора start завершується помилкою", () => {
    const step = new HeatingStep({});
    expect(() => step.start({ tT: 100, H: 1 })).toThrow(/Regulator not defined/);
    expect(step.state).toBe("error");
  });

  it("при H=0 одразу ставить ціль і завершується, коли PV входить у зону", () => {
    const regulator = makeRegulator({ pv: 100, processValue: 0 });
    const step = new HeatingStep({
      regulator,
      period: 60,
      regs: { dT: { min: -5, max: 5 } },
    });

    step.start({ tT: 100, H: 0, startT: 0 });
    expect(step.state).toBe("going");

    const ok = step.calculate();

    expect(ok).toBe(true);
    expect(step.state).toBe("finish");
    expect(step.setPoint).toBe(100);
    expect(step.startT).toBe(0);
    expect(regulator.points.at(-1)).toBe(100);
  });

  it("веде уставку лінійно від startT до tT і завершується в нижній зоні", () => {
    const regulator = makeRegulator();
    const step = new HeatingStep({
      regulator,
      period: 60,
      regs: { dT: { min: -5, max: 5 } },
    });
    Object.defineProperty(regulator, "processValue", {
      get() {
        return step.timer >= 5 * 60000 ? 96 : 0;
      },
    });

    step.start({ tT: 100, H: 10, startT: 0 });
    const ok = tickUntilDone(step);

    expect(ok).toBe(true);
    expect(step.state).toBe("finish");
    expect(regulator.points).toEqual([0, 10, 20, 30, 40, 50]);
    expect(step.PV).toBe(96);
  });

  it("при перевищенні H+errH переходить у error", () => {
    const regulator = makeRegulator({ pv: 0 });
    const step = new HeatingStep({ regulator, period: 60 });

    step.start({ tT: 100, H: 1, errH: 1, startT: 0 });

    expect(() => tickUntilDone(step)).toThrow("Time is over");
    expect(step.state).toBe("error");
    expect(step.timer).toBe(180000);
    expect(step.lastChangeTime).toEqual(expect.any(Number));
  });

  it("кидає Over heating, коли PV досягає tT + dT.max", () => {
    const regulator = makeRegulator({ pv: 200 });
    const step = new HeatingStep({
      regulator,
      period: 60,
      regs: { dT: { min: -5, max: 5 } },
    });

    step.start({ tT: 100, H: 10, startT: 20 });
    expect(() => step.calculate()).toThrow(
      "Over heating: currentT=200 > 105 [tT=100; dT.max=5]",
    );
    expect(step.state).toBe("error");
  });

  it("не контролює перегрів, коли dT.max = null", () => {
    const regulator = makeRegulator({ pv: 180 });
    const step = new HeatingStep({
      regulator,
      period: 60,
      regs: { dT: { min: -2, max: null } },
    });

    step.start({ tT: 100, H: 0, startT: 20 });
    const ok = step.calculate();

    expect(ok).toBe(true);
    expect(step.PV).toBe(180);
    expect(step.state).toBe("finish");
  });

  it("stop зупиняє крок і регулятор", () => {
    const regulator = makeRegulator({ pv: 0 });
    const step = new HeatingStep({ regulator, period: 60 });

    step.start({ tT: 100, H: 10, startT: 20 });
    expect(step.state).toBe("going");

    const ok = step.stop();

    expect(ok).toBe(true);
    expect(step.state).toBe("stopped");
    expect(regulator.stopped).toBe(true);
  });

  it("не змінює коефіцієнти ПІД: їх задає батьківський код", () => {
    const regulator = makeRegulator({ pv: 80, kp: 1, ki: 2, kd: 3 });
    regulator.setParams = () => {
      throw new Error("setParams не має викликатися з кроку");
    };
    const step = new HeatingStep({
      regulator,
      period: 1,
      regs: { dT: { min: -5, max: 5 } },
    });

    step.start({
      tT: 80,
      H: 0,
      startT: 20,
      o: 4,
      ti: 0.2,
      td: 0.1,
    });
    step.calculate();

    expect(regulator.kp).toBe(1);
    expect(regulator.ki).toBe(2);
    expect(regulator.kd).toBe(3);
    expect(step.state).toBe("finish");
  });
});
