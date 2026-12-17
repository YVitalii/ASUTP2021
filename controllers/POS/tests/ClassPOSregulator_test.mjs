// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const POSregulator = require("../ClassPOSregulator.js");

function makeRegulator(overrides = {}) {
  return new POSregulator({
    id: "pos1",
    SP: 100,
    ...overrides,
  });
}

describe("POSregulator", () => {
  it("setParams змінює лише передані оперативні уставки", () => {
    const reg = makeRegulator({
      SP: 100,
      maxPower: 80,
      dSP: { min: -1, max: 0 },
    });

    reg.setParams({ setPoint: 180, maxPower: 150 });
    expect(reg.SP).toBe(180);
    expect(reg.setPoint).toBe(180);
    expect(reg.maxPower).toBe(100);
    expect(reg.dSP).toEqual({ min: -1, max: 0 });

    reg.setParams({
      SP: 70,
      dSP: { max: 2 },
      autoCalculate: true,
      period: 3,
      getPV: () => 1,
      setOutput: () => {},
      id: "other",
    });
    expect(reg.setPoint).toBe(70);
    expect(reg.dSP).toEqual({ min: -1, max: 2 });
    expect(reg.maxPower).toBe(100);
    expect(reg.autoCalculate).toBeUndefined();
    expect(reg.period).toBeUndefined();
    expect(reg.getPV).toBeUndefined();
    expect(reg.setOutput).toBeUndefined();
    expect(reg.id).toBe("pos1");

    reg.setParams();
    reg.setParams({});
    expect(reg.setPoint).toBe(70);
  });

  it("setRegs переносить tT і o в зону гістерезису", () => {
    const reg = makeRegulator();
    reg.setRegs({ tT: 180, o: -3 });
    expect(reg.setPoint).toBe(180);
    expect(reg.dSP).toEqual({ min: -3, max: 0 });
  });

  it("вимагає id", () => {
    expect(() => new POSregulator({})).toThrow(/id/);
  });

  it("має уставки за замовчуванням", () => {
    const reg = makeRegulator({ SP: undefined });
    expect(reg.SP).toBe(0);
    expect(reg.dSP).toEqual({ min: -1, max: 0 });
    expect(reg.maxPower).toBe(100);
    expect(reg.output).toBe(0);
    expect(reg.getOutput()).toBe(0);
    expect(reg.going).toBe(0);
  });

  it("обмежує maxPower діапазоном 0..100", () => {
    const reg = makeRegulator({ maxPower: 140 });
    expect(reg.maxPower).toBe(100);
    reg.maxPower = -20;
    expect(reg.maxPower).toBe(0);
    reg.maxPower = 0;
    expect(reg.maxPower).toBe(0);
    reg.maxPower = 35;
    expect(reg.maxPower).toBe(35);
    expect(() => {
      reg.maxPower = "heat";
    }).toThrow(/maxPower/);
  });

  it("приймає dSP і відхиляє min > max", () => {
    const reg = makeRegulator({ dSP: { min: -5, max: 1 } });
    expect(reg.dSP).toEqual({ min: -5, max: 1 });
    reg.dSP = { min: -2 };
    expect(reg.dSP).toEqual({ min: -2, max: 1 });
    expect(() => {
      reg.dSP = { min: 3, max: 1 };
    }).toThrow(/dSP.min/);
  });

  it("до старту повертає 0 і не є промісом", () => {
    const reg = makeRegulator({ SP: 200, maxPower: 80 });
    const output = reg.calculate(198);

    expect(output).toBe(0);
    expect(reg.getOutput()).toBe(0);
    expect(output).not.toBeInstanceOf(Promise);
    expect(reg.processValue).toBe(198);
  });

  it("вмикає maxPower нижче зони і вимикає вище неї", () => {
    const reg = makeRegulator({ maxPower: 80, SP: 200 });
    reg.start();

    expect(reg.calculate(198)).toBe(80);
    expect(reg.getOutput()).toBe(80);

    expect(reg.calculate(200)).toBe(0);
    expect(reg.getOutput()).toBe(0);
  });

  it("зберігає позицію всередині гістерезису", () => {
    const reg = makeRegulator({ SP: 100, maxPower: 100 });
    reg.start();

    expect(reg.calculate(20)).toBe(100);
    expect(reg.calculate(99.5)).toBe(100);
    expect(reg.calculate(100)).toBe(0);
    expect(reg.calculate(99.5)).toBe(0);
    expect(reg.calculate(99)).toBe(100);
  });

  it("на межі зони вмикається на нижньому порозі і вимикається на верхньому", () => {
    const reg = makeRegulator({ SP: 100, dSP: { min: -1, max: 0 } });
    reg.start();

    expect(reg.calculate(99)).toBe(100);
    expect(reg.calculate(100)).toBe(0);
  });

  it("утримуючи увімкнений стан, підхоплює новий maxPower", () => {
    const reg = makeRegulator({ SP: 100 });
    reg.start();
    expect(reg.calculate(90)).toBe(100);

    reg.maxPower = 40;
    expect(reg.calculate(99.4)).toBe(40);
    expect(reg.getOutput()).toBe(40);
  });

  it("start(SP) задає ціль, stop() гасить вихід", () => {
    const reg = makeRegulator({ SP: 0 });
    reg.start(50);
    expect(reg.SP).toBe(50);
    expect(reg.going).toBe(1);
    expect(reg.calculate(10)).toBe(100);

    reg.stop();
    expect(reg.going).toBe(0);
    expect(reg.output).toBe(0);
    expect(reg.getOutput()).toBe(0);

    expect(reg.calculate(49.5)).toBe(0);
    expect(reg.getState().value).toBe(0);
  });

  it("відхиляє нечислове значення", () => {
    const reg = makeRegulator();
    reg.start();
    expect(() => reg.calculate("hot")).toThrow(/processValue/);
  });
});
