// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const HeatingStep = require("../HeatingStep.js");

function makeRegulator(overrides = {}) {
  const points = [];
  const regulator = {
    processValue: 0,
    pv: 0,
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
    ...overrides,
  };
  return regulator;
}

describe("HeatingStep", () => {
  it("створюється без regs і зберігає регулятор", () => {
    const regulator = makeRegulator();
    const step = new HeatingStep({ regulator, period: 60 });

    expect(step.regulator).toBe(regulator);
    expect(step.state).toBe("waiting");
    expect(step.regs.tT).toBe(0);
    expect(step.regs.dT).toEqual({ min: -5, max: 5 });
    expect(step.period).toBe(60);
  });

  it("без регулятора start завершується помилкою", async () => {
    const step = new HeatingStep({});
    await expect(step.start({ tT: 100, H: 1 })).rejects.toThrow(
      /Regulator not defined/,
    );
  });

  it("при H=0 одразу ставить ціль і завершується, коли PV входить у зону", async () => {
    const regulator = makeRegulator({ pv: 100, processValue: 0 });
    const step = new HeatingStep({
      regulator,
      period: 60,
      regs: { dT: { min: -5, max: 5 } },
    });

    const ok = await step.start({ tT: 100, H: 0, startT: 0 });

    expect(ok).toBe(true);
    expect(step.state).toBe("finish");
    expect(step.setPoint).toBe(100);
    expect(step.startT).toBe(0);
    expect(regulator.points.at(-1)).toBe(100);
  });

  it("веде уставку лінійно від startT до tT і завершується в нижній зоні", async () => {
    const regulator = makeRegulator();
    regulator.getPV = async function () {
      return this.points.length >= 6 ? 96 : 0;
    };
    const step = new HeatingStep({
      regulator,
      period: 60,
      regs: { dT: { min: -5, max: 5 } },
    });

    const ok = await step.start({ tT: 100, H: 10, startT: 0 });

    expect(ok).toBe(true);
    expect(step.state).toBe("finish");
    expect(regulator.points).toEqual([0, 10, 20, 30, 40, 50]);
    expect(step.processValue).toBe(96);
  });

  it("при перевищенні H+errH переходить у error", async () => {
    const regulator = makeRegulator({ pv: 0 });
    const step = new HeatingStep({ regulator, period: 60 });

    const ok = await step.start({ tT: 100, H: 1, errH: 1, startT: 0 });

    expect(ok).toBe(false);
    expect(step.state).toBe("error");
    expect(step.msg).toBe("Time is over");
    expect(step.timer).toBe(180000);
    expect(step.endTime).toEqual(expect.any(Number));
  });

  it("під час охолодження знижує уставку і завершується зверху зони", async () => {
    const regulator = makeRegulator({ processValue: 200, pv: 200 });
    regulator.getPV = async function () {
      return this.points.length >= 4 ? 100 : 200;
    };
    const step = new HeatingStep({
      regulator,
      period: 60,
      regs: { dT: { min: -5, max: 5 } },
    });

    const ok = await step.start({ tT: 100, H: 10 });

    expect(ok).toBe(true);
    expect(step.startT).toBe(200);
    expect(step.state).toBe("finish");
    expect(regulator.points).toEqual([200, 190, 180, 170]);
  });

  it("stop зупиняє крок і регулятор", async () => {
    const regulator = makeRegulator({ pv: 0 });
    const step = new HeatingStep({ regulator, period: 60 });
    regulator.calculate = async () => {
      await step.stop();
    };

    const ok = await step.start({ tT: 100, H: 10, startT: 20 });

    expect(ok).toBe(false);
    expect(step.state).toBe("stopped");
    expect(regulator.stopped).toBe(true);
  });

  it("передає o, ti, td у setParams регулятора", async () => {
    const regulator = makeRegulator({ pv: 80 });
    regulator.setParams = function (params) {
      Object.assign(this, params);
    };
    const step = new HeatingStep({
      regulator,
      period: 1,
      regs: { dT: { min: -5, max: 5 } },
    });

    await step.start({
      tT: 80,
      H: 0,
      startT: 20,
      o: 4,
      ti: 0.2,
      td: 0.1,
    });

    expect(regulator.kp).toBe(4);
    expect(regulator.ki).toBe(0.2);
    expect(regulator.kd).toBe(0.1);
    expect(step.state).toBe("finish");
  });
});
