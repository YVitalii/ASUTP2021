// @vitest-environment node
import { describe, it, expect, afterAll } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";

const require = createRequire(import.meta.url);
const Trp08Simulator = require("../trp08_simulator.js");
const Furnace = require("../../../furnaceModel/ClassFurnaceModel.js");
const ThermoRegulator = require("../../../simpleThermoRegulator/ThermoRegulator.js");

const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "trp08-sim-"));
afterAll(() => fs.rmSync(homeDir, { recursive: true, force: true }));

function make(props = {}) {
  return new Trp08Simulator({
    id: "trp08",
    homeDir,
    ...props,
  });
}

describe("Trp08Simulator constructor", () => {
  it("без furnaceModel створює піч через defaultFurnace", () => {
    const sim = make();

    expect(sim.furnaceModel).toBeInstanceOf(Furnace);
    expect(sim.furnaceModel.getT()).toBe(20);
    expect(sim.furnaceModel.power).toBeGreaterThanOrEqual(55000 * 0.85);
    expect(sim.furnaceModel.power).toBeLessThanOrEqual(55000 * 1.15);
  });

  it("приймає задану модель печі", () => {
    const furnaceModel = new Furnace({ power: 10000 });
    const sim = make({ furnaceModel });

    expect(sim.furnaceModel).toBe(furnaceModel);
  });

  it("за замовчуванням maxT=450 і period=2", () => {
    const sim = make();

    expect(sim.maxT).toBe(450);
    expect(sim.period).toBe(2);
    expect(sim.thermoRegulator.maxT).toBe(450);
    expect(sim.thermoRegulator.period).toBe(2);
    expect(sim.furnaceModel.period).toBe(2);
  });

  it("передає заданий period у регулятор і модель печі", () => {
    const sim = make({ maxT: 700, period: 5 });

    expect(sim.maxT).toBe(700);
    expect(sim.period).toBe(5);
    expect(sim.thermoRegulator.maxT).toBe(700);
    expect(sim.thermoRegulator.period).toBe(5);
    expect(sim.furnaceModel.period).toBe(5);
    expect(sim.furnaceModel.model.period).toBe(5);
    expect(sim.furnaceModel.maxT).toBe(700);
  });

  it("без props.period бере period із заданої моделі печі", () => {
    const furnaceModel = new Furnace({ power: 55000, period: 4 });
    const sim = make({ furnaceModel });

    expect(sim.period).toBe(4);
    expect(sim.thermoRegulator.period).toBe(4);
    expect(sim.furnaceModel.period).toBe(4);
  });

  it("зберігає addr приладу в мережі RS485", () => {
    const sim = make({ addr: 2 });

    expect(sim.addr).toBe(2);
  });

  it("створює this.thermoRegulator", () => {
    const sim = make();

    expect(sim.thermoRegulator).toBeInstanceOf(ThermoRegulator);
  });

  it("зв'язує температуру печі з входом регулятора", async () => {
    const furnaceModel = new Furnace({ power: 55000 });
    const sim = make({ furnaceModel });

    expect(await sim.thermoRegulator.getPV()).toBe(furnaceModel.getT());
    expect(await sim.thermoRegulator.getPV()).toBe(20);
  });

  it("зв'язує вихід регулятора з потужністю печі", async () => {
    const furnaceModel = new Furnace({ power: 55000 });
    const sim = make({ furnaceModel });

    await sim.thermoRegulator.setOut(40);

    expect(furnaceModel.heatingPower).toBe(0.4 * 55000);
  });
});

describe("Trp08Simulator calculate", () => {
  it("спочатку рахує піч, потім регулятор читає нову температуру", async () => {
    const furnaceModel = new Furnace({ power: 55000, deltaTime: 2 });
    const sim = make({ furnaceModel });
    furnaceModel.setHeatingPower(100);

    await sim.calculate();

    expect(furnaceModel.getT()).toBeGreaterThan(20);
    expect(sim.thermoRegulator.regs.T).toBe(furnaceModel.getT());
  });

  it("після пуску передає потужність регулятора в піч", async () => {
    const furnaceModel = new Furnace({ power: 55000, deltaTime: 2 });
    const sim = make({ furnaceModel, maxT: 700 });
    sim.thermoRegulator.regs.T = furnaceModel.getT();
    sim.thermoRegulator.regs.tT = 600;
    sim.thermoRegulator.regs.H = 20;
    sim.thermoRegulator.regs.Y = 10;
    sim.thermoRegulator.regs.regMode = "pid";
    sim.thermoRegulator.regs.o = 6;
    sim.thermoRegulator.regs.ti = 2;
    sim.thermoRegulator.start();

    for (let i = 0; i < 8; i++) await sim.calculate();

    expect(sim.thermoRegulator.state).toBe("heating");
    expect(furnaceModel.heatingPower).toBeGreaterThan(0);
    expect(furnaceModel.getT()).toBeGreaterThan(20);
    expect(sim.thermoRegulator.regs.T).toBe(furnaceModel.getT());
  });

  it("коли програма не виконується, піч отримує 0", async () => {
    const furnaceModel = new Furnace({ power: 55000, deltaTime: 2 });
    const sim = make({ furnaceModel, maxT: 700 });

    await sim.calculate();
    expect(sim.thermoRegulator.state).toBe("waiting");
    expect(sim.thermoRegulator.regulator.getOutput()).toBe(0);
    expect(furnaceModel.heatingPower).toBe(0);

    sim.thermoRegulator.regs.T = furnaceModel.getT();
    sim.thermoRegulator.regs.tT = 600;
    sim.thermoRegulator.regs.H = 20;
    sim.thermoRegulator.regs.Y = 10;
    sim.thermoRegulator.regs.o = 6;
    sim.thermoRegulator.regs.ti = 2;
    sim.thermoRegulator.start();
    for (let i = 0; i < 8; i++) await sim.calculate();
    expect(furnaceModel.heatingPower).toBeGreaterThan(0);

    sim.thermoRegulator.stop();
    await sim.calculate();

    expect(sim.thermoRegulator.state).toBe("waiting");
    expect(sim.thermoRegulator.regulator.getOutput()).toBe(0);
    expect(furnaceModel.heatingPower).toBe(0);
  });

  it("при Over heating зупиняє регулятор і скидає потужність печі", async () => {
    const furnaceModel = new Furnace({ power: 55000, deltaTime: 2 });
    const sim = make({ furnaceModel, maxT: 700 });
    sim.thermoRegulator.regs.T = furnaceModel.getT();
    sim.thermoRegulator.regs.tT = 600;
    sim.thermoRegulator.regs.H = 20;
    sim.thermoRegulator.regs.Y = 10;
    sim.thermoRegulator.regs.regMode = "pid";
    sim.thermoRegulator.regs.o = 6;
    sim.thermoRegulator.regs.ti = 2;
    sim.thermoRegulator.start();

    for (let i = 0; i < 8; i++) await sim.calculate();
    expect(furnaceModel.heatingPower).toBeGreaterThan(0);

    sim.thermoRegulator.regs.maxT = furnaceModel.getT();
    await expect(sim.calculate()).rejects.toThrow("Over heating");

    expect(sim.thermoRegulator.state).toBe("error");
    expect(sim.thermoRegulator.regulator.getOutput()).toBe(0);
    expect(furnaceModel.heatingPower).toBe(0);
  });
});
