// @vitest-environment node
import { describe, it, expect, vi } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const ClassDevManagerGeneral = require("../ClassDevManagerGeneral.js");

function makeIface(opened = true) {
  return {
    send() {},
    isOpened: opened,
    addDevice() {},
  };
}

function makeDriver(overrides = {}) {
  return {
    has() {
      return true;
    },
    async getRegPromise() {
      return [{ value: 25, detail: { afterGet: { note: "ok" } } }];
    },
    async setRegPromise(props) {
      return { value: props.value };
    },
    ...overrides,
  };
}

function makeManager(overrides = {}) {
  return new ClassDevManagerGeneral({
    id: "dev1",
    iface: makeIface(),
    addr: 1,
    driver: makeDriver(),
    period: { if: { timeOut: 0.01, deviceBusy: 0.01 } },
    regs: [
      { id: "T", type: "number", min: 0, max: 100, readonly: true },
      { id: "tT", type: "number", min: 0, max: 100 },
    ],
    ...overrides,
  });
}

function timeoutError() {
  const err = new Error("timeout");
  err.code = 13;
  return err;
}

function modbusError() {
  const err = new Error("illegal data address");
  err.code = 2;
  return err;
}

describe("ClassDevManagerGeneral", () => {
  describe("constructor", () => {
    it("ставить emulatorSettings=null і emulation=false", () => {
      const manager = makeManager();
      expect(manager.emulatorSettings).toBe(null);
      expect(manager.emulation).toBe(false);
      expect(manager.furnace).toBe(null);
    });

    it("додає регістри з props.regs", () => {
      const manager = makeManager();
      expect(manager.regs.T).toBeTruthy();
      expect(manager.regs.tT).toBeTruthy();
    });

    it("кидає помилку, якщо driver без getRegPromise або setRegPromise", () => {
      expect(
        () =>
          makeManager({
            driver: { getRegPromise() {}, has() { return true; } },
          }),
      ).toThrow(/getRegPromise.*setRegPromise/);
      expect(
        () =>
          makeManager({
            driver: { setRegPromise() {}, has() { return true; } },
          }),
      ).toThrow(/getRegPromise.*setRegPromise/);
    });
  });

  describe("aliases and cache", () => {
    it("getReg і setReg посилаються на getRegister і setRegister", () => {
      const manager = makeManager();
      expect(manager.getReg).toBe(manager.getRegister);
      expect(manager.setReg).toBe(manager.setRegister);
      expect(manager.getAddT).toBeUndefined();
    });

    it("getReg повертає кеш, а getRegDirectly читає прилад", async () => {
      const getRegPromise = vi.fn(async () => [{ value: 25 }]);
      const manager = makeManager({ driver: makeDriver({ getRegPromise }) });

      expect(await manager.getReg("T")).toBe(25);
      expect(getRegPromise).toHaveBeenCalledTimes(1);

      manager.regs.T.value = 30;
      expect(await manager.getReg("T")).toBe(30);
      expect(getRegPromise).toHaveBeenCalledTimes(1);

      getRegPromise.mockResolvedValueOnce([{ value: 41 }]);
      const direct = await manager.getRegDirectly("T");
      expect(direct).toEqual([{ value: 41 }]);
      expect(getRegPromise).toHaveBeenCalledTimes(2);
    });

    it("setReg пише через setRegDirectly і повертає значення", async () => {
      const setRegPromise = vi.fn(async (props) => ({ value: props.value }));
      const manager = makeManager({ driver: makeDriver({ setRegPromise }) });

      expect(await manager.setReg("tT", 40)).toBe(40);
      expect(setRegPromise).toHaveBeenCalledTimes(1);
      expect(manager.regs.tT.value).toBe(40);
    });
  });

  describe("getRegsValues / setRegs", () => {
    it("getRegsValues читає регістри через getReg", async () => {
      const manager = makeManager();
      const values = await manager.getRegsValues("T;tT");
      expect(values).toEqual({ T: 25, tT: 25, offLine: false });
    });

    it("setRegs перевіряє значення, пише в прилад і повертає відповідь як getRegsValues", async () => {
      const setRegPromise = vi.fn(async (props) => ({ value: props.value }));
      const manager = makeManager({ driver: makeDriver({ setRegPromise }) });

      const res = await manager.setRegs({ tT: 55 });
      expect(res).toEqual({ tT: 55, offLine: false });
      expect(setRegPromise).toHaveBeenCalledTimes(1);

      await expect(manager.setRegs({ tT: 140 })).rejects.toThrow(/max/);
      await expect(manager.setRegs({ T: 10 })).rejects.toThrow(/readonly/);
      await expect(manager.setRegs({ missing: 1 })).rejects.toThrow(/undefined/);
    });
  });

  describe("calculate", () => {
    it("без емулятора нічого не робить", async () => {
      const manager = makeManager();
      await expect(manager.calculate()).resolves.toBeUndefined();
    });

    it("викликає calculate емулятора", async () => {
      const manager = makeManager();
      const calculate = vi.fn(async () => {});
      manager.emulator = { calculate };
      await manager.calculate();
      expect(calculate).toHaveBeenCalledTimes(1);
    });
  });

  describe("iteration", () => {
    it("якщо порт закритий, одразу повертає null", async () => {
      const manager = makeManager({ iface: makeIface(false) });
      const started = Date.now();
      expect(await manager.iteration(async () => 1, { regName: "T" })).toBe(
        null,
      );
      expect(Date.now() - started).toBeLessThan(200);
      expect(await manager.getReg("T")).toBe(null);
    });

    it("валідну помилку Modbus кидає одразу", async () => {
      const getRegPromise = vi.fn(async () => {
        throw modbusError();
      });
      const manager = makeManager({ driver: makeDriver({ getRegPromise }) });

      await expect(manager.getRegDirectly("T")).rejects.toThrow(
        /illegal data address/,
      );
      expect(getRegPromise).toHaveBeenCalledTimes(1);
      expect(manager.timeoutErrorsCounter).toBe(0);
      expect(manager.offLine).toBe(false);
    });

    it("після timeoutErrorsCounter > 5 ставить offLine і знову опитує прилад", async () => {
      let calls = 0;
      let offLineOnRetry = false;
      const manager = makeManager({
        driver: makeDriver({
          async getRegPromise() {
            calls += 1;
            if (calls <= 6) throw timeoutError();
            offLineOnRetry = manager.offLine;
            return [{ value: 18 }];
          },
        }),
      });

      const res = await manager.getRegDirectly("T");
      expect(calls).toBe(7);
      expect(offLineOnRetry).toBe(true);
      expect(res).toEqual([{ value: 18 }]);
      expect(manager.timeoutErrorsCounter).toBe(0);
      expect(manager.offLine).toBe(false);
    });
  });
});
