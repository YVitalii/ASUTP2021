// @vitest-environment node
import { describe, it, expect, afterEach } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const {
  decorateDate,
  restoreDate,
  RealDate,
} = require("../decorateDate.js");

afterEach(() => {
  restoreDate();
});

describe("decorateDate", () => {
  it("без емуляції не змінює Date і лишає реальний час", () => {
    const before = RealDate.now();
    const result = decorateDate({
      config: { emulateDevices: 0 },
      entity: { period: 30000 },
    });

    expect(result).toBe(RealDate);
    expect(Date).toBe(RealDate);
    expect(Date.now()).toBeGreaterThanOrEqual(before);
    expect(Date.period).toBeUndefined();
    expect(typeof Date.calculate).toBe("undefined");
  });

  it("в емуляції додає period, currentTime, start і calculate", () => {
    decorateDate({
      config: { emulateDevices: 1 },
      entity: { period: 30000 },
    });

    expect(Date.period).toBe(30000);
    expect(typeof Date.currentTime).toBe("number");
    expect(typeof Date.start).toBe("function");
    expect(typeof Date.calculate).toBe("function");
    expect(Date.now()).toBe(Date.currentTime);
  });

  it("Date.now і new Date() повертають модельний currentTime", () => {
    decorateDate({
      config: { emulateDevice: true },
      period: 5000,
    });

    const started = Date.currentTime;
    expect(Date.now()).toBe(started);
    expect(new Date().getTime()).toBe(started);
    expect(new Date().toISOString()).toBe(new RealDate(started).toISOString());
  });

  it("calculate зсуває час на period, start повертає до реального now", () => {
    decorateDate({
      config: { emulateDevices: 1 },
      period: 30000,
    });

    const t0 = Date.now();
    Date.calculate();
    expect(Date.now()).toBe(t0 + 30000);
    expect(new Date().getTime()).toBe(t0 + 30000);

    Date.calculate();
    expect(Date.now()).toBe(t0 + 60000);

    const beforeStart = RealDate.now();
    Date.start();
    expect(Date.now()).toBeGreaterThanOrEqual(beforeStart);
    expect(Date.now()).toBeLessThanOrEqual(RealDate.now());
  });

  it("new Date з явним аргументом не підміняє переданий час", () => {
    decorateDate({
      config: { emulateDevices: 1 },
      period: 1000,
    });

    const explicit = new Date("2026-12-22T10:00:00.000Z");
    expect(explicit.toISOString()).toBe("2026-12-22T10:00:00.000Z");
    expect(Date.parse("2026-12-22T10:00:00.000Z")).toBe(explicit.getTime());
  });

  it("без period в емуляції кидає помилку", () => {
    expect(() =>
      decorateDate({
        config: { emulateDevices: 1 },
        entity: {},
      })
    ).toThrow(/period/);
    expect(Date).toBe(RealDate);
  });
});
