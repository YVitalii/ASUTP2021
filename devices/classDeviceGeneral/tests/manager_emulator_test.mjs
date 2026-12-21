// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";
import path from "path";

const require = createRequire(import.meta.url);
const ClassDevManagerGeneral = require("../ClassDevManagerGeneral.js");
const Trp08Manager = require("../../trp08/manager.js");
const Emulator = require("../../trp08/emulator");
const Furnace = require("../../furnaceModel/ClassFurnaceModel.js");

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
    const furnace = new Furnace({ power: 55000 });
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
    expect(manager.emulator.furnaceModel).toBe(furnace);
    expect(iface.devices[2]).toBe(manager.emulator);
    expect(Emulator).toBe(
      require(path.join(__dirname, "../../trp08/emulator")),
    );
  });
});
