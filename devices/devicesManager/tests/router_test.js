// cd ./devices/devicesManager/
// node --test ./tests/router_test.js

const { describe, it, before, after } = require("node:test");
const { equal, ok } = require("node:assert");
const express = require("express");
const ClassDevicesManager = require("../ClassDevicesManager.js");
const MaxPRO_645 = require("../../WAD-MIO-MAXPro-645/manager.js");
const TRP08 = require("../../trp08/manager.js");
const ClassDevManagerGeneral = require("../../classDeviceGeneral/Manager/ClassDevManagerGeneral.js");

function u16(value) {
  const buf = Buffer.alloc(2);
  buf.writeUInt16BE(value, 0);
  return buf;
}

function toBCD(val) {
  return parseInt(("0000" + String(val)).slice(-4), 16);
}

function createMaxproIface(state = {}) {
  const regs = {
    AI: state.AI != null ? state.AI : 0,
    AO: state.AO != null ? state.AO : 0,
    DI: state.DI != null ? state.DI : 0,
    DO: state.DO != null ? state.DO : 0,
    SN: state.SN != null ? state.SN : 0x12345678,
  };
  return {
    id: "maxpro-fake",
    isOpened: true,
    regs,
    send(req, cb) {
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
      cb(new Error("Unexpected MAXPro request"));
    },
  };
}

const TRP_ADDR = {
  0x0000: "state",
  0x0001: "T",
  0x0002: "timer",
  0x0003: "regMode",
  0x0100: "tT",
  0x0120: "H",
  0x0140: "Y",
  0x0160: "o",
  0x0180: "ti",
  0x01a0: "td",
  0x01c0: "u",
};

function createTrpIface(state = {}) {
  const regs = {
    state: state.state != null ? state.state : 7,
    T: state.T != null ? state.T : 20,
    timer: 0,
    regMode: state.regMode != null ? state.regMode : 1,
    tT: state.tT != null ? state.tT : 100,
    H: 0,
    Y: 0,
    o: 10,
    ti: 0,
    td: 0,
    u: 0,
  };
  return {
    id: "trp-fake",
    isOpened: true,
    regs,
    send(req, cb) {
      const name = TRP_ADDR[req.addr];
      if (!name) {
        cb(new Error("Unexpected TRP register " + req.addr));
        return;
      }
      if (req.FC === 3) {
        const raw =
          name === "state" || name === "regMode" ? regs[name] : toBCD(regs[name]);
        cb(null, u16(raw));
        return;
      }
      if (req.FC === 6) {
        if (name === "state" || name === "regMode") {
          regs[name] = req.data;
        } else {
          regs[name] = parseInt(req.data.toString(16), 10);
        }
        cb(null, u16(req.data));
        return;
      }
      cb(new Error("Unexpected TRP FC " + req.FC));
    },
  };
}

async function post(baseUrl, urlPath, body) {
  const response = await fetch(baseUrl + urlPath, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {}),
  });
  return response.json();
}

describe("devicesManager router", { concurrency: false }, () => {
  let server;
  let baseUrl;
  let maxpro;
  let trp;
  let devicesManager;

  before(async () => {
    devicesManager = new ClassDevicesManager({
      baseUrl: "/entity/test",
    });
    maxpro = new MaxPRO_645({
      iface: createMaxproIface({ SN: 11, AI: 0xffff, AO: 0, DI: 1, DO: 0 }),
      addr: 71,
      id: "maxpro71",
    });
    trp = new TRP08({
      iface: createTrpIface({ T: 20, tT: 100, state: 7 }),
      addr: 2,
      id: "furnace",
    });
    devicesManager.addDevice(maxpro.id, maxpro);
    devicesManager.addDevice(trp.id, trp);

    const app = express();
    app.use(express.json());
    app.use((req, res, next) => {
      req.entity = {
        devicesManager,
        fullName: { ua: "test", en: "test", ru: "test" },
      };
      req.locals = { homeDir: require("path").resolve(__dirname, "../../..") };
      next();
    });
    app.use("/devicesManager/", ClassDevicesManager.createRouter());
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    if (!server) return;
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it("ClassDevManagerGeneral.router прив'язує роутер до приладу", () => {
    equal(typeof ClassDevManagerGeneral.router, "function");
    equal(typeof maxpro.router, "function");
    equal(typeof trp.router, "function");
    equal(ClassDevManagerGeneral.router(maxpro), maxpro._httpRouter);
    equal(ClassDevManagerGeneral.router(trp), trp._httpRouter);
    ok(maxpro._httpRouter !== trp._httpRouter);
  });

  it("POST /devicesManager/maxpro71/get/state іде в роутер MAXPro", async () => {
    const res = await post(baseUrl, "/devicesManager/maxpro71/get/state");
    equal(res.err, null);
    equal(res.data.AI, 100);
    equal(res.data.DI, 1);
    equal(res.data.DO, 0);
    equal(res.data.offLine, false);
    equal(res.data.T, undefined);
  });

  it("POST /devicesManager/furnace/get/state/compact іде в роутер ТРП-08", async () => {
    const res = await post(baseUrl, "/devicesManager/furnace/get/state/compact");
    equal(res.err, null);
    equal(res.data.T, 20);
    equal(res.data.tT, 100);
    equal(res.data.state, 7);
    equal(res.data.offLine, false);
    equal(res.data.AI, undefined);
  });

  it("POST /devicesManager/maxpro71/set пише регістри MAXPro", async () => {
    const res = await post(baseUrl, "/devicesManager/maxpro71/set", { DO: 1 });
    equal(res.err, null);
    equal(res.data.DO, 1);
  });

  it("POST /devicesManager/furnace/set пише регістри ТРП-08", async () => {
    const res = await post(baseUrl, "/devicesManager/furnace/set", { tT: 150 });
    equal(res.err, null);
    equal(res.data.tT, 150);
  });

  it("невідомий deviceId повертає повідомлення", async () => {
    const response = await fetch(baseUrl + "/devicesManager/missing/get/state", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    const text = await response.text();
    ok(text.includes("missing"));
  });
});
