// cd ./devices/WAD-MIO-MAXPro-645/
// node --test ./tests/routes_test.js

const { describe, it, before, after } = require("node:test");
const { equal, ok } = require("node:assert");
const express = require("express");
const Manager = require("../manager.js");
const createRouter = require("../routes/index.js");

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
  return {
    id: "fake",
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
      cb(new Error("Unexpected request"));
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

describe("MAXPro-645 routes", { concurrency: false }, () => {
  let server;
  let baseUrl;
  let iface;
  let device;

  before(async () => {
    iface = createIface({
      SN: 0x12345678,
      AI: 0xffff,
      AO: 0,
      DI: 0,
      DO: 0,
    });
    device = new Manager({
      iface,
      addr: 71,
      id: "flowN2",
    });
    const app = express();
    app.use(express.json());
    app.use("/", createRouter(device));
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    const address = server.address();
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  after(async () => {
    if (!server) return;
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  });

  it("POST /get/headers повертає опис модуля і регістрів", async () => {
    const res = await post(baseUrl, "/get/headers");
    equal(res.err, null);
    equal(res.data.id, "flowN2");
    equal(res.data.emulation, false);
    equal(res.data.fullComponent, false);
    equal(res.data.addr, 71);
    equal(res.data.SN, 0x12345678);
    ok(res.data.headers.ua);
    ok(res.data.headers.en);
    ok(res.data.comment.ua);
    ok(res.data.children.SN);
    ok(res.data.children.AI);
    ok(res.data.children.AO);
    ok(res.data.children.DI);
    ok(res.data.children.DO);
    equal(res.data.children.AI.id, "AI");
    equal(res.data.children.AI.type, "number");
    equal(res.data.children.DI.type, "lamp");
    equal(res.data.children.DO.type, "switch");
    equal(res.data.children.AO.min, 0);
    equal(res.data.children.AO.max, 100);
    equal(res.data.children.SN.readonly, true);
  });

  it("POST /get/state повертає AI, AO, DI, DO без SN", async () => {
    const res = await post(baseUrl, "/get/state");
    equal(res.err, null);
    equal(res.data.SN, undefined);
    equal(res.data.AI, 100);
    equal(res.data.AO, 0);
    equal(res.data.DI, 0);
    equal(res.data.DO, 0);
    equal(res.data.offLine, false);
  });

  it("POST /get/state округлює AI і AO до 0.1", async () => {
    iface.regs.AI = 1000;
    iface.regs.AO = 328;
    device.regs.AI.obsolescence = 0;
    device.regs.AO.obsolescence = 0;
    const res = await post(baseUrl, "/get/state");
    equal(res.err, null);
    equal(res.data.AI, 1.5);
    equal(res.data.AO, 0.5);
  });

  it("POST /set записує DO і AO", async () => {
    const res = await post(baseUrl, "/set", { DO: 1, AO: 44 });
    equal(res.err, null);
    equal(res.data.DO, 1);
    equal(iface.regs.DO, 1);
    equal(iface.regs.AO, parseInt((0xffff * 44) / 100));

    const state = await post(baseUrl, "/get/state");
    equal(state.err, null);
    equal(state.data.DO, 1);
  });

  it("POST /set відхиляє запис у readonly регістр", async () => {
    const res = await post(baseUrl, "/set", { AI: 10 });
    ok(res.err);
    equal(res.data, null);
  });

  it("POST /set відхиляє невідомий регістр", async () => {
    const res = await post(baseUrl, "/set", { XX: 1 });
    ok(res.err);
    equal(res.data, null);
  });
});
