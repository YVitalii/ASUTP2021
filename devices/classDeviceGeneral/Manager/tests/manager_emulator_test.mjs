// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";
import path from "path";

const require = createRequire(import.meta.url);
const ClassDevManagerGeneral = require("../ClassDevManagerGeneral.js");
const Trp08Manager = require("../../../trp08/manager.js");
const Emulator = require("../../../trp08/emulator");
const Furnace = require("../../../furnaceModel/ClassFurnaceModel.js");

function makeIface() {
  const devices = {};
  return {
    send() {},
    devices,
    addDevice(device) {
      devices[device.addr] = device;
    },
  };
}

function makeDriver() {
  return {
    getRegPromise() {},
    setRegPromise() {},
    has() {
      return true;
    },
  };
}

describe("ClassDevManagerGeneral emulator", () => {
  it("без emulate не створює емулятор і furnace=null", () => {
    const manager = new ClassDevManagerGeneral({
      id: "trp08",
      iface: makeIface(),
      addr: 1,
      driver: makeDriver(),
    });

    expect(manager.furnace).toBe(null);
    expect(manager.emulator).toBe(undefined);
  });

  it("при emulate=true бере емулятор з теки поточного менеджера", () => {
    const iface = makeIface();
    const furnace = { power: 55000 };
    const manager = new Trp08Manager({
      id: "furnace1",
      iface,
      addr: 2,
      emulate: true,
      emulator: { furnace },
    });

    expect(manager.furnace).toBe(furnace);
    expect(manager.emulator).toBeInstanceOf(Emulator);
    expect(manager.emulator.id).toBe("furnace1_e");
    expect(manager.emulator.addr).toBe(2);
    expect(manager.emulator.furnaceModel).toBeInstanceOf(Furnace);
    expect(manager.emulator.furnaceModel.power).toBe(55000);
    expect(manager.emulator.furnaceModel.id).toBe("furnace1_e_fMod");
    expect(manager.emulator.furnaceModel.ln).toBe("furnace1_e_fMod::");
    expect(iface.devices[2]).toBe(manager.emulator);
    expect(Emulator).toBe(
      require(path.join(__dirname, "../../../trp08/emulator")),
    );
  });

  it("для типової печі ставить id регулятора + _fMod", () => {
    const iface = makeIface();
    const manager = new Trp08Manager({
      id: "furnace2",
      iface,
      addr: 3,
      emulate: true,
      emulator: { furnace: null },
    });

    expect(manager.emulator.furnaceModel.id).toBe("furnace2_e_fMod");
    expect(manager.emulator.furnaceModel.ln).toBe("furnace2_e_fMod::");
  });

  it("не змінює назву моделі печі, якщо вона прийшла зовні", () => {
    const iface = makeIface();
    const furnace = {
      id: "zoneA",
      ln: "zoneA::",
      power: 55000,
    };
    const manager = new Trp08Manager({
      id: "furnace1",
      iface,
      addr: 2,
      emulate: true,
      emulator: { furnace },
    });

    expect(manager.emulator.furnaceModel.id).toBe("zoneA");
    expect(manager.emulator.furnaceModel.ln).toBe("zoneA::");
  });

  it("передає maxT емулятора в регулятор і модель печі", () => {
    const iface = makeIface();
    const manager = new Trp08Manager({
      id: "furnace1",
      iface,
      addr: 2,
      emulate: true,
      emulator: { furnace: null, maxT: 1000 },
    });

    expect(manager.emulator.maxT).toBe(1000);
    expect(manager.emulator.thermoRegulator.maxT).toBe(1000);
    expect(manager.emulator.furnaceModel.maxT).toBe(1000);
  });
});
