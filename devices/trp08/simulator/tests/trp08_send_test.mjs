// @vitest-environment node
import { describe, it, expect, afterAll } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";

const require = createRequire(import.meta.url);
const Trp08Simulator = require("../trp08_simulator.js");
const Furnace = require("../../../furnaceModel/ClassFurnaceModel.js");

const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "trp08-send-"));
afterAll(() => fs.rmSync(homeDir, { recursive: true, force: true }));

function make() {
  return new Trp08Simulator({
    id: "trp08-send",
    homeDir,
    furnaceModel: new Furnace({ power: 55000, deltaTime: 2 }),
  });
}

describe("Trp08Simulator send", () => {
  it("FC=3 читає стан стоп", () => {
    const sim = make();

    expect(sim.send(Buffer.from([3, 0x00, 0x00, 0x00, 0x01]))).toEqual(
      Buffer.from([0x00, 0x07]),
    );
  });

  it("FC=6 за 17 запускає програму", () => {
    const sim = make();

    sim.send(Buffer.from([6, 0x00, 0x00, 0x00, 17]));

    expect(sim.thermoRegulator.state).toBe("heating");
    expect(sim.send(Buffer.from([3, 0x00, 0x00, 0x00, 0x01]))).toEqual(
      Buffer.from([0x00, 27]),
    );
  });

  it("FC=3 читає температуру як слово BCD", () => {
    const sim = make();

    expect(sim.send(Buffer.from([3, 0x00, 0x01, 0x00, 0x01]))).toEqual(
      Buffer.from([0x00, 0x20]),
    );
  });

  it("FC=6 пише tT і FC=3 читає його назад", () => {
    const sim = make();

    sim.send(Buffer.from([6, 0x01, 0x00, 0x12, 0x55]));

    expect(sim.thermoRegulator.regs.tT).toBe(1255);
    expect(sim.send(Buffer.from([3, 0x01, 0x00, 0x00, 0x01]))).toEqual(
      Buffer.from([0x12, 0x55]),
    );
  });

  it("невідома адреса дає помилку з буфером 0x02", () => {
    const sim = make();

    try {
      sim.send(Buffer.from([3, 0x00, 0x10, 0x00, 0x01]));
      throw new Error("send мав кинути помилку");
    } catch (err) {
      expect(err.message).toBe("Не вірна адреса регістру");
      expect(err.buffer).toEqual(Buffer.from([0x83, 0x00, 0x02]));
    }
  });

  it("непідтримувана функція дає помилку з буфером 0x01", () => {
    const sim = make();

    try {
      sim.send(Buffer.from([4, 0x00, 0x00, 0x00, 0x01]));
      throw new Error("send мав кинути помилку");
    } catch (err) {
      expect(err.message).toBe("Функція 4 не підтримується");
      expect(err.buffer).toEqual(Buffer.from([0x84, 0x00, 0x01]));
    }
  });
});
