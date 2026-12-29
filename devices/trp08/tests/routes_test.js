// cd ./devices/trp08/
// node --test ./tests/routes_test.js

const { describe, it, before, after } = require("node:test");
const { equal, ok, deepEqual } = require("node:assert");
const express = require("express");
const Manager = require("../manager.js");
const createRouter = require("../routes/index.js");

function toBCD(val) {
  return parseInt(("0000" + String(val)).slice(-4), 16);
}

function toClock(minutes) {
  const hrs = parseInt(minutes / 60);
  const mins = minutes - hrs * 60;
  return toBCD(hrs * 100 + mins);
}

function word(value) {
  const buf = Buffer.alloc(2);
  buf.writeUInt16BE(value, 0);
  return buf;
}

const ADDR = {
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

function encode(name, value) {
  if (name === "state" || name === "regMode") return value;
  if (name === "timer" || name === "H" || name === "Y") return toClock(value);
  return toBCD(value);
}

function createIface(state = {}) {
  const regs = {
    state: state.state != null ? state.state : 7,
    T: state.T != null ? state.T : 20,
    timer: state.timer != null ? state.timer : 0,
    regMode: state.regMode != null ? state.regMode : 1,
    tT: state.tT != null ? state.tT : 100,
    H: state.H != null ? state.H : 0,
    Y: state.Y != null ? state.Y : 0,
    o: state.o != null ? state.o : 10,
    ti: state.ti != null ? state.ti : 0,
    td: state.td != null ? state.td : 0,
    u: state.u != null ? state.u : 0,
  };
  return {
    id: "fake",
    isOpened: true,
    regs,
    send(req, cb) {
      const name = ADDR[req.addr];
      if (!name) {
        cb(new Error("Unexpected register " + req.addr));
        return;
      }
      if (req.FC === 3) {
        cb(null, word(encode(name, regs[name])));
        return;
      }
      if (req.FC === 6) {
        if (name === "state") {
          regs.state = req.data === 17 ? 27 : req.data === 1 ? 7 : req.data;
        } else if (name === "regMode") {
          regs[name] = req.data;
        } else if (name === "H" || name === "Y" || name === "timer") {
          const raw = req.data;
          const bcd = raw.toString(16).padStart(4, "0");
          regs[name] = parseInt(bcd.slice(0, 2), 10) * 60 + parseInt(bcd.slice(2), 10);
        } else {
          regs[name] = parseInt(req.data.toString(16), 10);
        }
        cb(null, word(req.data));
        return;
      }
      cb(new Error("Unexpected FC " + req.FC));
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

describe("TRP-08 routes", { concurrency: false }, () => {
  let server;
  let baseUrl;
  let iface;
  let device;

  before(async () => {
    iface = createIface();
    device = new Manager({
      iface,
      addr: 2,
      id: "furnace",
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
    const res = await post(baseUrl, "/get/headers", { fullComponent: true });
    equal(res.err, null);
    equal(res.data.id, "furnace");
    equal(res.data.emulation, false);
    equal(res.data.fullComponent, true);
    equal(res.data.addr, 2);
    ok(res.data.headers.ua);
    ok(res.data.comment);
    equal(typeof res.data.comment.ua, "string");
    ok(res.data.children.T);
    ok(res.data.children.state);
    ok(res.data.children.tT);
    equal(res.data.children.T.readonly, true);
    equal(res.data.children.tT.id, "tT");
    equal(res.data.SN, undefined);
  });

  it("POST /get/state/compact повертає offLine, state, tT, T", async () => {
    const res = await post(baseUrl, "/get/state/compact");
    equal(res.err, null);
    deepEqual(Object.keys(res.data).sort(), ["T", "offLine", "state", "tT"]);
    equal(res.data.offLine, false);
    equal(res.data.state, 7);
    equal(res.data.tT, 100);
    equal(res.data.T, 20);
  });

  it("POST /get/state/full повертає всі регістри", async () => {
    const res = await post(baseUrl, "/get/state/full");
    equal(res.err, null);
    deepEqual(Object.keys(res.data).sort(), [
      "H",
      "T",
      "Y",
      "o",
      "offLine",
      "regMode",
      "state",
      "tT",
      "td",
      "ti",
      "timer",
      "u",
    ]);
    equal(res.data.T, 20);
    equal(res.data.tT, 100);
    equal(res.data.state, 7);
    equal(res.data.regMode, 1);
    equal(res.data.o, 10);
    equal(res.data.ti, 0);
    equal(res.data.td, 0);
    equal(res.data.H, 0);
    equal(res.data.Y, 0);
    equal(res.data.timer, 0);
    equal(res.data.u, 0);
    equal(res.data.offLine, false);
  });

  it("POST /set записує вказані регістри", async () => {
    const res = await post(baseUrl, "/set", { tT: 150, H: 30, Y: 10, o: 12 });
    equal(res.err, null);
    equal(res.data.tT, 150);
    equal(res.data.H, 30);
    equal(res.data.Y, 10);
    equal(res.data.o, 12);
    equal(iface.regs.tT, 150);
    equal(iface.regs.H, 30);

    device.regs.tT.obsolescence = 0;
    const state = await post(baseUrl, "/get/state/compact");
    equal(state.err, null);
    equal(state.data.tT, 150);
  });

  it("POST /set Пуск і Стоп повертають state 27 або 7", async () => {
    const started = await post(baseUrl, "/set", { state: 17 });
    equal(started.err, null);
    equal(started.data.state, 27);
    equal(iface.regs.state, 27);

    device.regs.state.obsolescence = 0;
    const running = await post(baseUrl, "/get/state/compact");
    equal(running.data.state, 27);

    const stopped = await post(baseUrl, "/set", { state: 1 });
    equal(stopped.err, null);
    equal(stopped.data.state, 7);
    equal(iface.regs.state, 7);
  });

  it("POST /set відхиляє запис у readonly регістр", async () => {
    const res = await post(baseUrl, "/set", { T: 40 });
    ok(res.err);
    equal(res.data, null);
  });

  it("POST /set відхиляє невідомий регістр", async () => {
    const res = await post(baseUrl, "/set", { XX: 1 });
    ok(res.err);
    equal(res.data, null);
  });
});
