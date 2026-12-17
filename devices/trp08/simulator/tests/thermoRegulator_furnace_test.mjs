// @vitest-environment node
import { describe, it, expect, afterEach, vi } from "vitest";
import { createRequire } from "module";
import fs from "fs";
import os from "os";
import path from "path";

const require = createRequire(import.meta.url);
const ThermoRegulator = require("../ThermoRegulator.js");
const Furnace = require("../../../furnaceModel/ClassFurnaceModel.js");

const logFile = path.resolve(
  "E:/node/ASUTP2021/tests/testEntity/loggerManager/2026-12-17_14-15.log",
);
const simStart = Date.parse("2026-12-17T14:15:00.000Z");

function fixed(value, digits) {
  const n = Number(value);
  return Number.isFinite(n) ? n.toFixed(digits) : "";
}

describe("ThermoRegulator і модель печі", () => {
  let homeDir;
  /** @type {import("vitest").MockInstance | undefined} */
  let setTimeoutSpy;

  afterEach(() => {
    setTimeoutSpy?.mockRestore();
    if (homeDir) fs.rmSync(homeDir, { recursive: true, force: true });
  });

  it("програма tT=200, H=20, Y=10, regMode=pid доходить до finished", async () => {
    // Модель сама ставить setTimeout. У тесті час крокуємо вручну.
    setTimeoutSpy = vi.spyOn(global, "setTimeout").mockImplementation(() => 0);
    homeDir = fs.mkdtempSync(path.join(os.tmpdir(), "thermo-furnace-"));

    const furnace = new Furnace({
      ln: "testFurnace::",
      initialTemperature: 20,
      heatCapacity: 1000,
      power: 7000,
      deltaTime: 2,
    });
    const device = new ThermoRegulator({
      id: "furnace-pid",
      homeDir,
      period: furnace.deltaTime,
        maxT: 700,
      getPV: async () => furnace.getTSync(),
      setOut: async (power) => furnace.setPower(power),
    });

      device.regs.tT = 600;
    device.regs.H = 20;
    device.regs.Y = 10;
    device.regs.regMode = "pid";
    device.regs.o = 2 * 3;
      device.regs.ti = 2;
    device.pid.processValue = furnace.getTSync();
    device.start();
    // Без нижньої межі крок нагріву не завершується за температурою.
    device.heatingStep.regs.dT.min = -5;

    const states = new Set();
    let guard = 0;
    const limit = 8000;
    const rows = ["time\tT\tsetPoint\tqp\tqi\toutput"];
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    try {
      while (
        device.state !== "finished" &&
        device.state !== "error" &&
        guard < limit
      ) {
        await device.calculate();
        const reg = device.regulator;
        rows.push(
          [
            new Date(simStart + guard * furnace.deltaTime * 1000).toISOString(),
            fixed(device.regs.T, 1),
            fixed(reg.realSetPoint, 1),
            fixed(reg.qp, 2),
            fixed(reg.qi, 2),
            fixed(reg.getOutput(), 2),
          ].join("\t"),
        );
        states.add(device.state);
        if (device.state === "finished" || device.state === "error") break;
        await device.setOut(reg.getOutput());
        furnace.updateTemperature();
        guard += 1;
      }

      if (device.state === "finished") {
        device.pid.calculate(furnace.getTSync());
        await furnace.setPower(0);
        const coolSteps = Math.round((10 * 60) / furnace.deltaTime);
        for (let i = 0; i < coolSteps; i++) {
          furnace.updateTemperature();
          guard += 1;
          await device.calculate();
          rows.push(
            [
              new Date(
                simStart + guard * furnace.deltaTime * 1000,
              ).toISOString(),
              fixed(device.regs.T, 1),
              fixed(device.pid.realSetPoint, 1),
              fixed(device.pid.qp, 2),
              fixed(device.pid.qi, 2),
              fixed(device.pid.getOutput(), 2),
            ].join("\t"),
          );
        }
      }
    } finally {
      logSpy.mockRestore();
      fs.mkdirSync(path.dirname(logFile), { recursive: true });
      fs.writeFileSync(logFile, rows.join("\n") + "\n", "utf8");
    }

    const logged = fs.readFileSync(logFile, "utf8").trim().split(/\r?\n/);
    expect(logged[0]).toBe("time\tT\tsetPoint\tqp\tqi\toutput");
    expect(logged.length).toBeGreaterThan(100);
    expect(logged[1].split("\t")).toHaveLength(6);
    expect(logged[1].startsWith("2026-12-17T14:15:")).toBe(true);

      expect(device.regs.tT).toBe(600);
    expect(device.regs.H).toBe(20);
    expect(device.regs.Y).toBe(10);
    expect(device.regs.regMode).toBe(1);
    expect(device.regulator).toBe(device.pid);
    expect(states.has("heating")).toBe(true);
    expect(states.has("holding")).toBe(true);
    expect(device.state).toBe("finished");
    expect(device.activeStep).toBe(null);
    expect(device.pid.kp).toBe(6);
      expect(device.pid.ki).toBe(2);
    expect(device.pid.going).toBe(0);
    expect(guard).toBeLessThan(limit);

    const coolSteps = Math.round((10 * 60) / 2);
    const finishRow = logged[logged.length - 1 - coolSteps];
    const endRow = logged[logged.length - 1];
    const temperatureAtFinish = Number(finishRow.split("\t")[1]);
    const temperatureAtEnd = Number(endRow.split("\t")[1]);
    const peak = Math.max(
      ...logged.slice(1).map((line) => Number(line.split("\t")[1])),
    );
      expect(peak).toBeGreaterThan(590);
    expect(temperatureAtEnd).toBeLessThan(temperatureAtFinish);
    expect(
      Date.parse(endRow.split("\t")[0]) - Date.parse(finishRow.split("\t")[0]),
    ).toBeGreaterThanOrEqual(10 * 60 * 1000);
    expect(Number(endRow.split("\t")[5])).toBe(0);
  }, 30000);
});
