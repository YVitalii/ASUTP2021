// @vitest-environment node
import { describe, it, expect, afterAll } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";

const require = createRequire(import.meta.url);
const ThermoRegulator = require("../ThermoRegulator.js");
const HeatingStep = require("../HeatingStep.js");
const HoldingStep = require("../HoldingStep.js");

const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "thermo-reg-"));
afterAll(() => fs.rmSync(homeDir, { recursive: true, force: true }));

function make(props = {}) {
  return new ThermoRegulator({
    id: "tr",
    homeDir,
    getPV: async () => 20,
    setOut: async () => {},
    ...props,
  });
}

describe("ThermoRegulator", () => {
  it("вимагає id, getPV і setOut, за замовчуванням чекає з ПІД", () => {
    expect(() =>
      new ThermoRegulator({ getPV: async () => 0, setOut: async () => {} })
    ).toThrow(/id/);
    expect(() =>
      new ThermoRegulator({ id: "tr", homeDir, setOut: async () => {} })
    ).toThrow(/getPV/);
    expect(() =>
      new ThermoRegulator({ id: "tr", homeDir, getPV: async () => 0 })
    ).toThrow(/setOut/);
    expect(() =>
      new ThermoRegulator({
        id: "tr",
        getPV: async () => 0,
        setOut: async () => {},
      })
    ).toThrow(/homeDir/);

    const device = make();
    expect(device.id).toBe("tr");
    expect(device.ln).toBe("tr::");
    expect(make({ id: "zone1", ln: "zone1::Thermo::" }).ln).toBe(
      "zone1::Thermo::"
    );
    expect(device.header).toEqual({
      ua: "Терморегулятор",
      en: "Thermoregulator",
      ru: "Терморегулятор",
    });
    expect(device.maxT).toBe(450);
    expect(device.regs.maxT).toBe(450);
    expect(device.pid.ln).toBe("tr_PID::");
    expect(device.poz.ln).toBe("tr_POS::");
    expect(device.pid.inputRange).toEqual({ min: -10, max: 450 * 1.01 });
    expect(device.period).toBe(null);
    expect(device.state).toBe("waiting");
    expect(device.activeStep).toBe(null);
    expect(device.heatingStep).toBeInstanceOf(HeatingStep);
    expect(device.holdingStep).toBeInstanceOf(HoldingStep);
    expect(device.heatingStep.id).toBe("heating");
    expect(device.holdingStep.id).toBe("holding");
    expect(device.heatingStep.regulator).toBe(device.pid);
    expect(device.holdingStep.regulator).toBe(device.pid);
    expect(device.heatingStep.state).toBe("waiting");
    expect(device.holdingStep.state).toBe("waiting");
    expect(device.regulator).toBe(device.pid);
    expect(device.regs.tT).toBe(100);
    expect(device.regs.H).toBe(100);
    expect(device.regs.Y).toBe(100);
    expect(device.regs.regMode).toBe(1);
    expect(device.regs.o).toBe(2);
    expect(device.pid.kp).toBe(2);
    expect(device.regs.ti).toBe(0);
    expect(device.regs.td).toBe(0);
  });

  it("приймає maxT і period", () => {
    const device = make({ maxT: 600, period: 2 });
    expect(device.maxT).toBe(600);
    expect(device.regs.maxT).toBe(600);
    expect(device.pid.inputRange).toEqual({ min: -10, max: 600 * 1.01 });
    expect(device.period).toBe(2);
    expect(device.heatingStep.period).toBe(2);
    expect(device.holdingStep.period).toBe(2);
  });

  it("regMode перемикає активний регулятор", () => {
    const device = make();
    device.regs.regMode = "poz";
    expect(device.regs.regMode).toBe(2);
    expect(device.regulator).toBe(device.poz);
    expect(device.heatingStep.regulator).toBe(device.poz);
    expect(device.holdingStep.regulator).toBe(device.poz);

    device.regs.regMode = 1;
    expect(device.regulator).toBe(device.pid);
    expect(() => {
      device.regs.regMode = "onoff";
    }).toThrow(/Invalid regMode/);
  });

  it("o, ti, td пише в ПІД, а o в позиційному режимі задає dSP", () => {
    const device = make();
    device.regs.ti = 0.4;
    device.regs.td = 1.5;
    expect(device.pid.ki).toBe(0.4);
    expect(device.pid.kd).toBe(1.5);

    device.regs.regMode = 2;
    device.regs.o = -3;
    expect(device.poz.dSP).toEqual({ min: -3, max: 0 });
    device.regs.ti = 0.9;
    expect(device.pid.ki).toBe(0.4);
  });

  it("tT, H і Y потрапляють у поточний крок", () => {
    const device = make();
    const heating = new HeatingStep({
      regulator: device.pid,
      id: "heating",
    });
    heating.id = "heating";
    device.activeStep = heating;

    device.regs.tT = 180;
    device.regs.H = 40;
    device.regs.Y = 15;

    expect(heating.setPoint).toBe(180);
    expect(heating.H).toBe(40);
    expect(heating.Y).toBeUndefined();

    const holding = new HoldingStep({ regulator: device.pid });
    holding.id = "holding";
    device.activeStep = holding;
    device.regs.Y = 25;
    device.regs.H = 7;

    expect(holding.Y).toBe(25);
    expect(holding.H).toBeUndefined();
  });

  it("T записує температуру, timer читається з кроку", () => {
    const device = make();
    const processValueBefore = device.pid.processValue;
    device.regs.T = 25;
    expect(device.regs.T).toBeCloseTo(25, 5);
    expect(device.pid.processValue).toBeCloseTo(processValueBefore, 5);

    device.start();
    expect(device.pid.processValue).toBeCloseTo(25, 5);

    device.regs.T = 30;
    expect(device.regs.T).toBeCloseTo(30, 5);
    expect(device.pid.processValue).toBeCloseTo(30, 5);

    device.stop();
    device.regs.T = 40;
    expect(device.regs.T).toBeCloseTo(40, 5);
    expect(device.pid.processValue).toBeCloseTo(30, 5);

    expect(device.regs.timer).toBe(0);
    device.regs.timer = 5;
    expect(device.regs.timer).toBe(0);

    device.activeStep = { id: "holding", timer: 4000 };
    device.regs.timer = 5;
    expect(device.regs.timer).toBe(4000);
  });

  it("без файла створює ${id}.cfg зі значеннями за замовчуванням", () => {
    const device = make({ id: "fresh" });
    const file = path.join(homeDir, "fresh.cfg");
    expect(device.homeDir).toBe(path.resolve(homeDir));
    expect(fs.existsSync(file)).toBe(true);
    expect(JSON.parse(fs.readFileSync(file, "utf8"))).toEqual({
      tT: 100,
      H: 100,
      Y: 100,
      regMode: 1,
      o: 2,
      ti: 0,
      td: 0,
    });
    expect(device.regs.tT).toBe(100);
    expect(device.pid.kp).toBe(2);
  });

  it("завантажує налаштування з наявного ${id}.cfg", () => {
    const file = path.join(homeDir, "saved.cfg");
    fs.writeFileSync(
      file,
      JSON.stringify({
        tT: 250,
        H: 30,
        Y: 12,
        regMode: 2,
        o: -5,
        ti: 0.2,
        td: 0.3,
      }),
      "utf8"
    );
    const device = make({ id: "saved" });
    expect(device.regs.tT).toBe(250);
    expect(device.regs.H).toBe(30);
    expect(device.regs.Y).toBe(12);
    expect(device.regs.regMode).toBe(2);
    expect(device.regulator).toBe(device.poz);
    expect(device.poz.dSP).toEqual({ min: -5, max: 0 });
    expect(device.regs.ti).toBe(0.2);
    expect(device.regs.td).toBe(0.3);
  });

  it("start передає регістри регулятору і запускає крок нагріву", () => {
    const device = make({ id: "run" });
    device.regs.o = 4;
    device.regs.ti = 0.3;
    device.regs.td = 0.1;
    device.regs.tT = 180;
    device.pid.processValue = 20;

    device.start();

    expect(device.pid.kp).toBe(4);
    expect(device.pid.ki).toBe(0.3);
    expect(device.pid.kd).toBe(0.1);
    expect(device.pid.going).toBe(1);
    expect(device.state).toBe("heating");
    expect(device.activeStep).toBe(device.heatingStep);
    expect(device.heatingStep.state).toBe("going");
    expect(device.heatingStep.H).toBe(100);
    expect(device.heatingStep.regs.tT).toBe(180);
    expect(device.heatingStep.startT).toBeCloseTo(20, 5);
    expect(device.pid.realSetPoint).toBeCloseTo(20, 5);

    device.start();
    expect(device.state).toBe("heating");
    expect(device.heatingStep.state).toBe("going");
    expect(device.pid.going).toBe(1);
  });

  it("start у позиційному режимі задає зону з o", () => {
    const device = make({ id: "poz-run" });
    device.regs.regMode = 2;
    device.regs.o = -4;
    device.regs.tT = 90;
    device.poz.processValue = 30;

    device.start();

    expect(device.regulator).toBe(device.poz);
    expect(device.poz.dSP).toEqual({ min: -4, max: 0 });
    expect(device.poz.going).toBe(1);
    expect(device.activeStep).toBe(device.heatingStep);
    expect(device.heatingStep.startT).toBe(30);
    expect(device.poz.setPoint).toBe(30);
  });

  it("calculate у waiting лише оновлює T", async () => {
    let t = 33;
    const device = make({
      id: "wait-calc",
      getPV: async () => t,
    });

    await device.calculate();

    expect(device.state).toBe("waiting");
    expect(device.activeStep).toBe(null);
    expect(device.regs.T).toBeCloseTo(33, 5);
    expect(device.heatingStep.state).toBe("waiting");
    expect(device.regulator.getOutput()).toBe(0);
  });

  it("коли програма не виконується, регулятор видає 0", async () => {
    let t = 20;
    const device = make({
      id: "stop-out",
      period: 60,
      getPV: async () => t,
    });
    device.pid.processValue = 20;
    device.start();
    await device.calculate();
    await device.calculate();
    expect(device.regulator.getOutput()).toBeGreaterThan(0);

    device.stop();
    expect(device.state).toBe("waiting");
    expect(device.regulator.getOutput()).toBe(0);

    await device.calculate();
    expect(device.regulator.getOutput()).toBe(0);
  });

  it("calculate веде нагрів, потім витримку і завершує програму", async () => {
    let t = 20;
    const device = make({
      id: "run-calc",
      period: 60,
      getPV: async () => t,
    });
    device.regs.Y = 1;
    device.pid.processValue = 20;
    device.start();
    device.heatingStep.regs.dT.min = -2;

    await device.calculate();
    expect(device.state).toBe("heating");
    expect(device.activeStep).toBe(device.heatingStep);
    expect(device.heatingStep.state).toBe("going");
    expect(device.regs.T).toBeCloseTo(20, 5);

    t = 100;
    await device.calculate();
    expect(device.heatingStep.state).toBe("finish");
    expect(device.state).toBe("heating");

    await device.calculate();
    expect(device.state).toBe("holding");
    expect(device.activeStep).toBe(device.holdingStep);
    expect(device.holdingStep.state).toBe("finish");

    await device.calculate();
    expect(device.state).toBe("finished");
    expect(device.activeStep).toBe(null);
    expect(device.pid.going).toBe(0);
    expect(device.pid.getOutput()).toBe(0);

    t = 10;
    await device.calculate();
    expect(device.state).toBe("finished");
  });

  it("помилка кроку зупиняє регулятор зі станом error", async () => {
    let t = 20;
    const device = make({
      id: "err-calc",
      period: 60,
      getPV: async () => t,
    });
    device.pid.processValue = 20;
    device.start();
    device.heatingStep.regs.dT.max = 5;
    t = 200;

    await device.calculate();

    expect(device.state).toBe("error");
    expect(device.activeStep).toBe(null);
    expect(device.pid.going).toBe(0);
  });

  it("T вище regs.maxT зупиняє регулятор з Over heating", async () => {
    const device = make({
      id: "overheat",
      maxT: 450,
      getPV: async () => 451,
    });
    device.pid.processValue = 20;
    device.start();

    await expect(device.calculate()).rejects.toThrow("Over heating");
    expect(device.state).toBe("error");
    expect(device.regs.T).toBeCloseTo(451, 5);
    expect(device.activeStep).toBe(null);
    expect(device.pid.going).toBe(0);
  });

  it("getState знімає регістри, складові регулятора і стан", () => {
    const device = make({ id: "state" });
    device.pid.output = 12;
    device.pid.qp = 3;
    device.pid.qi = 4;
    device.pid.qt = 5;

    expect(device.getState()).toMatchObject({
      tT: 100,
      H: 100,
      Y: 100,
      regMode: 1,
      o: 2,
      ti: 0,
      td: 0,
      timer: 0,
      maxT: 450,
      output: 12,
      qp: 3,
      qi: 4,
      qt: 5,
      state: "waiting",
    });
  });
});
