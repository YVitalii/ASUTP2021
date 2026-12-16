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
    expect(device.period).toBe(null);
    expect(device.state).toBe("waiting");
    expect(device.currentStep).toBe(null);
    expect(device.heatingStep).toBeInstanceOf(HeatingStep);
    expect(device.holdingStep).toBeInstanceOf(HoldingStep);
    expect(device.heatingStep.id).toBe("heating");
    expect(device.holdingStep.id).toBe("holding");
    expect(device.heatingStep.regulator).toBe(device.pid);
    expect(device.holdingStep.regulator).toBe(device.pid);
    expect(device.heatingStep.state).toBe("waiting");
    expect(device.holdingStep.state).toBe("waiting");
    expect(device.regulator).toBe(device.pid);
    expect(device.pid.autoCalculation).toBe(false);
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
    expect(device.period).toBe(2);
    expect(device.pid.period).toBe(2000);
    expect(device.poz.period).toBe(2000);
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
    device.currentStep = heating;

    device.regs.tT = 180;
    device.regs.H = 40;
    device.regs.Y = 15;

    expect(heating.setPoint).toBe(180);
    expect(heating.H).toBe(40);
    expect(heating.Y).toBeUndefined();

    const holding = new HoldingStep({ regulator: device.pid });
    holding.id = "holding";
    device.currentStep = holding;
    device.regs.Y = 25;
    device.regs.H = 7;

    expect(holding.Y).toBe(25);
    expect(holding.H).toBeUndefined();
  });

  it("timer і T лише читаються", () => {
    const device = make();
    expect(device.regs.timer).toBe(0);
    expect(() => {
      device.regs.timer = 5;
    }).toThrow("Read only register");
    expect(() => {
      device.regs.T = 5;
    }).toThrow("Read only register");

    device.currentStep = { id: "holding", timer: 4000 };
    expect(device.regs.timer).toBe(4000);
    expect(device.regs.T).toBe(device.pid.processValue);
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
});
