// cd ./devices/WAD-MIO-MAXPro-645/
// node --test ./tests/manager_test.js

const { equal, rejects, ok } = require("node:assert");
const { describe, it } = require("node:test");
const Manager = require("../manager.js");

function u16(value) {
  const buf = Buffer.alloc(2);
  buf.writeUInt16BE(value, 0);
  return buf;
}

function createIface(state = {}) {
  const regs = {
    AI: state.AI != null ? state.AI : 0,
    AO: state.AO != null ? state.AO : 0,
    DI: state.DI != null ? state.DI : 0,
    DO: state.DO != null ? state.DO : 0,
    SN: state.SN != null ? state.SN : 0x12345678,
  };
  const sent = [];
  return {
    id: "fake",
    isOpened: true,
    sent,
    regs,
    send(req, cb) {
      sent.push(req);
      if (req.FC === 3) {
        if (req.addr === 0x0002) {
          const buf = Buffer.alloc(4);
          buf.writeUInt32BE(regs.SN, 0);
          cb(null, buf);
          return;
        }
        if (req.addr === 0x400b) {
          cb(null, u16(regs.AI));
          return;
        }
        if (req.addr === 0x400f) {
          cb(null, u16(regs.AO));
          return;
        }
        if (req.addr === 0x4012) {
          cb(null, u16(regs.DI));
          return;
        }
        if (req.addr === 0x4014) {
          cb(null, u16(regs.DO));
          return;
        }
      }
      if (req.FC === 6) {
        if (req.addr === 0x400f) regs.AO = req.data;
        if (req.addr === 0x4014) regs.DO = req.data;
        cb(null, u16(req.data));
        return;
      }
      cb(new Error("Unexpected request"));
    },
  };
}

function createDev(iface, extra = {}) {
  return new Manager({
    iface,
    addr: 71,
    id: "flowN2",
    ...extra,
  });
}

describe("MaxPRO_645 manager", () => {
  it("створюється зі старого виклику (iface, addr)", () => {
    const iface = createIface();
    const dev = new Manager(iface, 73);
    equal(dev.addr, 73);
    equal(dev.getId(), 73);
    equal(dev instanceof Manager, true);
    ok(dev.regs.AI);
    ok(dev.regs.AO);
    ok(dev.regs.DI);
    ok(dev.regs.DO);
  });

  it("створюється з props {iface, addr, id}", () => {
    const iface = createIface();
    const dev = createDev(iface);
    equal(dev.addr, 71);
    equal(dev.id, "flowN2");
    equal(dev.driver.has("AI"), true);
  });

  it("getAI читає відсотки з аналогового входу", async () => {
    const iface = createIface({ AI: 0xffff });
    const dev = createDev(iface);
    equal(await dev.getAI(), 100);
    equal(iface.sent[0].addr, 0x400b);
    equal(iface.sent[0].id, 71);
  });

  it("getAI бере значення з кешу, поки воно актуальне", async () => {
    const iface = createIface({ AI: 0xffff });
    const dev = createDev(iface);
    equal(await dev.getAI(), 100);
    iface.regs.AI = 0;
    equal(await dev.getAI(), 100);
    equal(iface.sent.length, 1);
  });

  it("setAO пише відсотки і обмежує діапазон 0..100", async () => {
    const iface = createIface();
    const dev = createDev(iface);
    equal(await dev.setAO(50), 50);
    equal(iface.regs.AO, parseInt((0xffff * 50) / 100));
    equal(await dev.setAO(150), 100);
    equal(iface.regs.AO, 0xffff);
    equal(await dev.setAO(-5), 0);
    equal(iface.regs.AO, 0);
  });

  it("getDI повертає 0 або 1 без інверсії", async () => {
    const iface = createIface({ DI: 0 });
    const dev = createDev(iface);
    equal(await dev.getDI(), 0);

    const iface2 = createIface({ DI: 1 });
    const dev2 = createDev(iface2);
    equal(await dev2.getDI(), 1);
  });

  it("setDO пише 0 або 1", async () => {
    const iface = createIface();
    const dev = createDev(iface);
    equal(await dev.setDO(1), 1);
    equal(iface.regs.DO, 1);
    equal(await dev.getDO(), 1);
    equal(await dev.setDO(0), 0);
    equal(iface.regs.DO, 0);
  });

  it("setAI і setDI відхиляють запис", async () => {
    const dev = createDev(createIface());
    await rejects(() => dev.setAI(10), /reading/);
    await rejects(() => dev.setDI(1), /reading/);
  });

  it("getCompactHtml і getFullHtml віддають шаблон із fullComponent", () => {
    const dev = createDev(createIface());
    const compact = dev.getCompactHtml({
      prefix: "devicesManager_",
      baseUrl: "/entity/test/devicesManager/",
    });
    const full = dev.getFullHtml();
    ok(compact.includes('class="MAXPro645"'));
    ok(compact.includes('id="devicesManager_flowN2"'));
    ok(compact.includes('data-device-id="flowN2"'));
    ok(compact.includes('data-full="false"'));
    ok(
      compact.includes(
        'data-base-url="/entity/test/devicesManager/flowN2"',
      ),
    );
    ok(compact.includes("/device_maxpro/device_maxpro.js"));
    ok(full.includes('id="flowN2"'));
    ok(full.includes('data-full="true"'));
  });

  it("getParams повертає значення регістрів", async () => {
    const iface = createIface({ AI: 0xffff, AO: 0 });
    const dev = createDev(iface);
    const res = await dev.getParams("AI;AO");
    equal(res.AI, 100);
    equal(res.AO, 0);
    equal(res.offLine, false);
  });
});
