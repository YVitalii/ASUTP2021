// cd ./devices/WAD-MIO-MAXPro-645/
// node --test ./tests/emulator_test.js

const { describe, it } = require("node:test");
const { equal, throws, deepEqual } = require("node:assert");
const Emulator = require("../emulator");

function word(value) {
  const buf = Buffer.alloc(2);
  buf.writeUInt16BE(value, 0);
  return buf;
}

function make(extra = {}) {
  return new Emulator({ id: "maxpro-e", addr: 71, SN: 0x12345678, ...extra });
}

describe("MAXPro-645 emulator", () => {
  it("стартує з DI=DO=0 і AI=AO=0", () => {
    const sim = make();
    equal(sim.DI, 0);
    equal(sim.DO, 0);
    equal(sim.AI, 0);
    equal(sim.AO, 0);
  });

  it("карта регістрів бере адреси з driver.js", () => {
    const sim = make();
    deepEqual(Object.keys(sim.rs485_map).map(Number).sort((a, b) => a - b), [
      0x0002, 0x0003, 0x400b, 0x400f, 0x4012, 0x4014,
    ]);
  });

  it("FC=3 читає SN як два регістри", () => {
    const sim = make();
    const data = sim.send(Buffer.from([3, 0x00, 0x02, 0x00, 0x02]));
    equal(data.readUInt32BE(0), 0x12345678);
  });

  it("запис AO копіюється в AI", () => {
    const sim = make();
    sim.send(Buffer.from([6, 0x40, 0x0f, 0xff, 0xff]));
    equal(sim.AO, 0xffff);
    equal(sim.AI, 0xffff);
    deepEqual(sim.send(Buffer.from([3, 0x40, 0x0b, 0x00, 0x01])), word(0xffff));
  });

  it("запис DO копіюється в DI", () => {
    const sim = make();
    sim.send(Buffer.from([6, 0x40, 0x14, 0x00, 0x01]));
    equal(sim.DO, 1);
    equal(sim.DI, 1);
    deepEqual(sim.send(Buffer.from([3, 0x40, 0x12, 0x00, 0x01])), word(1));
  });

  it("calculate тримає петлю DI←DO і AI←AO", async () => {
    const sim = make();
    sim.DO = 1;
    sim.AO = 0x8000;
    await sim.calculate();
    equal(sim.DI, 1);
    equal(sim.AI, 0x8000);
  });

  it("читання AI/DI і запис SN дають помилку лише читання", () => {
    const sim = make();
    throws(() => sim.rs485_map[0x400b].set(word(1)), /read-only/);
    throws(() => sim.rs485_map[0x4012].set(word(1)), /read-only/);
    throws(() => sim.send(Buffer.from([6, 0x00, 0x02, 0x00, 0x01])), /read-only/);
  });

  it("невідома адреса дає помилку з буфером 0x02", () => {
    const sim = make();
    try {
      sim.send(Buffer.from([3, 0x00, 0x10, 0x00, 0x01]));
      throw new Error("send мав кинути помилку");
    } catch (err) {
      equal(err.message, "Не вірна адреса регістру");
      deepEqual(err.buffer, Buffer.from([0x83, 0x00, 0x02]));
    }
  });
});
