// @vitest-environment node
import { describe, it, expect, afterAll } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";

const require = createRequire(import.meta.url);
const Trp08Simulator = require("../trp08_simulator.js");
const Furnace = require("../../../furnaceModel/ClassFurnaceModel.js");

const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "trp08-map-"));
afterAll(() => fs.rmSync(homeDir, { recursive: true, force: true }));

function make() {
  return new Trp08Simulator({
    id: "trp08-map",
    homeDir,
    furnaceModel: new Furnace({ power: 55000, deltaTime: 2 }),
  });
}

function word(value) {
  const buf = Buffer.alloc(2);
  buf.writeUInt16BE(value, 0);
  return buf;
}

describe("rs485_map", () => {
  it("читає стоп і за 17 запускає програму", () => {
    const sim = make();

    expect(sim.rs485_map[0x0000].get()).toEqual(word(7));

    sim.rs485_map[0x0000].set(word(17));

    expect(sim.thermoRegulator.state).toBe("heating");
    expect(sim.rs485_map[0x0000].get()).toEqual(word(23));
  });

  it("за 1 зупиняє програму", () => {
    const sim = make();
    sim.rs485_map[0x0000].set(word(17));
    sim.rs485_map[0x0000].set(word(1));

    expect(sim.thermoRegulator.state).toBe("waiting");
    expect(sim.rs485_map[0x0000].get()).toEqual(word(7));
  });

  it("читає температуру печі як BCD", () => {
    const sim = make();

    expect(sim.rs485_map[0x0001].get()).toEqual(Buffer.from([0x00, 0x20]));
    expect(() => sim.rs485_map[0x0001].set(Buffer.from([0x00, 0x01]))).toThrow(
      /read-only/,
    );
  });

  it("пише і читає tT, H, Y, o, ti, td", () => {
    const sim = make();

    sim.rs485_map[0x0100].set(Buffer.from([0x12, 0x55]));
    sim.rs485_map[0x0120].set(Buffer.from([0x01, 0x20]));
    sim.rs485_map[0x0140].set(Buffer.from([0x00, 0x10]));
    sim.rs485_map[0x0160].set(Buffer.from([0x00, 0x06]));
    sim.rs485_map[0x0180].set(Buffer.from([0x00, 0x02]));
    sim.rs485_map[0x01a0].set(Buffer.from([0x00, 0x00]));

    expect(sim.thermoRegulator.regs.tT).toBe(1255);
    expect(sim.thermoRegulator.regs.H).toBe(80);
    expect(sim.thermoRegulator.regs.Y).toBe(10);
    expect(sim.rs485_map[0x0100].get()).toEqual(Buffer.from([0x12, 0x55]));
    expect(sim.rs485_map[0x0120].get()).toEqual(Buffer.from([0x01, 0x20]));
    expect(sim.rs485_map[0x0160].get()).toEqual(Buffer.from([0x00, 0x06]));
  });

  it("regMode пишеться лише в стопі", () => {
    const sim = make();

    sim.rs485_map[0x0003].set(word(1));
    expect(sim.rs485_map[0x0003].get()).toEqual(word(1));

    sim.rs485_map[0x0000].set(word(17));
    expect(() => sim.rs485_map[0x0003].set(word(2))).toThrow(/stop mode/);
  });
});
