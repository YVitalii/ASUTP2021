// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const PID = require("../ClassPIDregulator.js");

function makePid(overrides = {}) {
  return new PID({
    id: "pid1",
    inputRange: { min: 0, max: 1000 },
    kp: 1,
    ki: 1,
    kd: 1,
    ...overrides,
  });
}

describe("PID.setParams", () => {
  it("встановлює kp, ki, kd, setPoint і не чіпає відсутні поля", () => {
    const pid = makePid();
    pid.setParams({ kp: 12, ki: 0.4, kd: 1.5, setPoint: 250 });

    expect(pid.kp).toBe(12);
    expect(pid.ki).toBe(0.4);
    expect(pid.kd).toBe(1.5);
    expect(pid.realSetPoint).toBe(250);
    expect(pid.setPoint).toBe(25);

    pid.setParams({ ki: 0 });
    expect(pid.kp).toBe(12);
    expect(pid.ki).toBe(0);
    expect(pid.kd).toBe(1.5);
    expect(pid.realSetPoint).toBe(250);
  });

  it("обмежує коефіцієнти і ігнорує прибрані поля", () => {
    const pid = makePid();

    pid.setParams({
      kp: 500,
      kiError: 5,
      manual: true,
      period: 2,
      autoCalculation: true,
      getPV: () => 99,
      setOutput: () => {},
      id: "other",
    });

    expect(pid.kp).toBe(100);
    expect(pid.kiError).toBe(5);
    expect(pid.manual).toBe(true);
    expect(pid.period).toBeUndefined();
    expect(pid.autoCalculation).toBeUndefined();
    expect(pid.getPV).toBeUndefined();
    expect(pid.setOutput).toBeUndefined();
    expect(pid.id).toBe("pid1");

    pid.setParams();
    pid.setParams({});
    expect(pid.kp).toBe(100);
    expect(pid.manual).toBe(true);
  });
});

describe("PID.setRegs", () => {
  it("переносить tT, o, ti і td", () => {
    const pid = makePid();
    pid.setRegs({ tT: 250, o: 3, ti: 0.2, td: 0.1 });
    expect(pid.realSetPoint).toBe(250);
    expect(pid.kp).toBe(3);
    expect(pid.ki).toBe(0.2);
    expect(pid.kd).toBe(0.1);
  });
});

describe("PID.calculate", () => {
  it("до старту повертає 0 і не є промісом", () => {
    const pid = makePid();
    const output = pid.calculate(250);

    expect(output).toBe(0);
    expect(pid.getOutput()).toBe(0);
    expect(output).not.toBeInstanceOf(Promise);
    expect(pid.processValue).toBe(250);
  });

  it("рахує вихід із переданого processValue", () => {
    const pid = makePid();
    pid.start(250);

    // PV=0 → 0%, SP=25%, error=25. qp=25, qi=0, qd=25 → 50
    expect(pid.calculate(0)).toBe(50);
    expect(pid.getOutput()).toBe(50);
    expect(pid.processValue).toBe(0);
  });

  it("у ручному режимі лишає попередній вихід", () => {
    const pid = makePid();
    pid.start(250);
    pid.calculate(0);
    pid.manual = true;

    expect(pid.calculate(1000)).toBe(50);
    expect(pid.getOutput()).toBe(50);
    expect(pid.processValue).toBe(1000);
  });

  it("після stop наступний розрахунок гасить вихід", () => {
    const pid = makePid();
    pid.start(250);
    pid.calculate(0);
    pid.stop();

    expect(pid.calculate(0)).toBe(0);
    expect(pid.getOutput()).toBe(0);
  });

  it("після stop одразу видає 0, без наступного розрахунку", () => {
    const pid = makePid();
    pid.start(250);
    pid.calculate(0);
    expect(pid.getOutput()).toBe(50);

    pid.stop();

    expect(pid.going).toBe(0);
    expect(pid.output).toBe(0);
    expect(pid.getOutput()).toBe(0);
  });

  it("відхиляє нечислове значення", () => {
    const pid = makePid();
    expect(() => pid.calculate("hot")).toThrow(/processValue/);
  });
});
