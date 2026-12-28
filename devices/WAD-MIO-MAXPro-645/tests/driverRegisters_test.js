// cd ./devices/WAD-MIO-MAXPro-645/
// node --test ./tests/driverRegisters_test.js

const { match, equal, notEqual } = require("node:assert");
const { describe, it } = require("node:test");
const driver = require("../driver.js");

function fakeIface(handler) {
  return {
    id: "fake",
    send(req, cb) {
      handler(req, cb);
    },
  };
}

function u16(value) {
  const buf = Buffer.alloc(2);
  buf.writeUInt16BE(value, 0);
  return buf;
}

function rawToPercent(raw) {
  return (100 / 0xffff) * raw;
}

describe("Driver's registers test:", () => {
  it("має регістри SN, AI, DI, AO, DO", () => {
    for (const id of ["SN", "AI", "DI", "AO", "DO"]) {
      equal(driver.has(id), true, `Register ${id} should exist`);
    }
    equal(driver.has("unknown"), false);
  });

  describe("SN", () => {
    let regName = "SN";
    it("_get()", () => {
      let res = driver.regs.get(regName)._get();
      equal(res.err, null, "err = null");
      equal(res.data.addr, 0x0002, "SN address should be 0x0002");
      equal(res.data.FC, 3, "Function should be FC3");
      equal(res.data.data, 2, "SN is uint32, should read 2 registers");
    });
    it("get_()", () => {
      let buf = Buffer.alloc(4);
      buf.writeUInt32BE(0x12345678, 0);
      let res = driver.regs.get(regName).get_(buf);
      equal(res.err, null, "err = null");
      equal(res.data.value, 0x12345678, "Should value=0x12345678");
    });
    it("get_() short buffer", () => {
      let res = driver.regs.get(regName).get_(Buffer.from([0x00, 0x01]));
      equal(res.data, null);
      notEqual(res.err, null);
      match(res.err.message, /Invalid buffer/);
    });
    it("_set(), set_()", () => {
      let res = driver.regs.get(regName)._set(1);
      equal(res.data, null);
      match(res.err.message, /readonly/, "SN should contain 'readonly'");
      res = driver.regs.get(regName).set_(Buffer.alloc(4));
      equal(res.data, null);
      match(res.err.message, /readonly/, "SN should contain 'readonly'");
    });
  }); // describe SN

  describe("AI", () => {
    let regName = "AI";
    it("_get()", () => {
      let res = driver.regs.get(regName)._get();
      equal(res.err, null, "err = null");
      equal(res.data.addr, 0x400b, "AI address should be 0x400B");
      equal(res.data.FC, 3, "Function should be FC3");
      equal(res.data.data, 1, "Register count should be 1");
    });
    it("get_()", () => {
      let res = driver.regs.get(regName).get_(u16(0));
      equal(res.err, null, "err = null");
      equal(res.data.value, 0, "0 raw should be 0%");

      res = driver.regs.get(regName).get_(u16(0xffff));
      equal(res.err, null, "err = null");
      equal(res.data.value, 100, "0xFFFF should be 100%");

      res = driver.regs.get(regName).get_(u16(0x8000));
      equal(res.err, null, "err = null");
      equal(res.data.value, rawToPercent(0x8000));
    });
    it("_set(), set_()", () => {
      let res = driver.regs.get(regName)._set(50);
      equal(res.data, null);
      match(res.err.message, /readonly/, "AI should contain 'readonly'");
    });
  }); // describe AI

  describe("DI", () => {
    let regName = "DI";
    it("_get()", () => {
      let res = driver.regs.get(regName)._get();
      equal(res.err, null, "err = null");
      equal(res.data.addr, 0x4012, "DI address should be 0x4012");
      equal(res.data.FC, 3, "Function should be FC3");
      equal(res.data.data, 1, "Register count should be 1");
    });
    it("get_() повертає 0 або 1 без інверсії", () => {
      let res = driver.regs.get(regName).get_(u16(0));
      equal(res.err, null, "err = null");
      equal(res.data.value, 0, "raw 0 should stay 0");

      res = driver.regs.get(regName).get_(u16(1));
      equal(res.err, null, "err = null");
      equal(res.data.value, 1, "raw 1 should stay 1");
    });
    it("_set(), set_()", () => {
      let res = driver.regs.get(regName)._set(1);
      equal(res.data, null);
      match(res.err.message, /readonly/, "DI should contain 'readonly'");
    });
  }); // describe DI

  describe("AO", () => {
    let regName = "AO";
    it("_get()", () => {
      let res = driver.regs.get(regName)._get();
      equal(res.err, null, "err = null");
      equal(res.data.addr, 0x400f, "AO address should be 0x400F");
      equal(res.data.FC, 3, "Function should be FC3");
      equal(res.data.data, 1, "Register count should be 1");
    });
    it("get_()", () => {
      let res = driver.regs.get(regName).get_(u16(0));
      equal(res.err, null, "err = null");
      equal(res.data.value, 0, "0 raw should be 0%");

      res = driver.regs.get(regName).get_(u16(0xffff));
      equal(res.err, null, "err = null");
      equal(res.data.value, 100, "0xFFFF should be 100%");
    });
    it("_set()", () => {
      let res = driver.regs.get(regName)._set(-1);
      equal(res.data, null);
      notEqual(res.err, null);
      match(res.err.message, /Invalid/, "AO should contain 'Invalid'");

      res = driver.regs.get(regName)._set(101);
      equal(res.data, null);
      match(res.err.message, /Invalid/, "AO should contain 'Invalid'");

      res = driver.regs.get(regName)._set(0);
      equal(res.err, null);
      equal(res.data.FC, 6, "Function should be FC6");
      equal(res.data.addr, 0x400f);
      equal(res.data.data, 0, "0% should write 0");

      res = driver.regs.get(regName)._set(100);
      equal(res.err, null);
      equal(res.data.data, 0xffff, "100% should write 0xFFFF");

      res = driver.regs.get(regName)._set(50);
      equal(res.err, null);
      equal(res.data.data, parseInt((0xffff * 50) / 100));
    });
    it("set_()", () => {
      let res = driver.regs.get(regName).set_(u16(0xffff));
      equal(res.err, null);
      equal(res.data.value, 100, "echo 0xFFFF should be 100%");
    });
  }); // describe AO

  describe("DO", () => {
    let regName = "DO";
    it("_get()", () => {
      let res = driver.regs.get(regName)._get();
      equal(res.err, null, "err = null");
      equal(res.data.addr, 0x4014, "DO address should be 0x4014");
      equal(res.data.FC, 3, "Function should be FC3");
      equal(res.data.data, 1, "Register count should be 1");
    });
    it("get_()", () => {
      let res = driver.regs.get(regName).get_(u16(0));
      equal(res.err, null, "err = null");
      equal(res.data.value, 0, "Should value=0");

      res = driver.regs.get(regName).get_(u16(1));
      equal(res.err, null, "err = null");
      equal(res.data.value, 1, "Should value=1");
    });
    it("_set()", () => {
      let res = driver.regs.get(regName)._set(2);
      equal(res.data, null);
      notEqual(res.err, null);
      match(res.err.message, /Invalid/, "DO should contain 'Invalid'");

      res = driver.regs.get(regName)._set(1);
      equal(res.err, null);
      equal(res.data.FC, 6, "Function should be FC6");
      equal(res.data.addr, 0x4014);
      equal(res.data.data, 1, "Should write 1");

      res = driver.regs.get(regName)._set(0);
      equal(res.err, null);
      equal(res.data.data, 0, "Should write 0");
    });
    it("set_()", () => {
      let res = driver.regs.get(regName).set_(u16(1));
      equal(res.err, null);
      equal(res.data.value, 1, "Value should be 1");

      res = driver.regs.get(regName).set_(u16(0));
      equal(res.err, null);
      equal(res.data.value, 0, "Value should be 0");
    });
  }); // describe DO

  describe("getRegPromise / setRegPromise", () => {
    it("читає AI через fake iface і приймає адресу в полі id", async () => {
      let sent = null;
      const iface = fakeIface((req, cb) => {
        sent = req;
        cb(null, u16(0xffff));
      });
      const res = await driver.getRegPromise({
        iface,
        id: 71,
        regName: "AI",
      });
      equal(sent.id, 71);
      equal(sent.FC, 3);
      equal(sent.addr, 0x400b);
      equal(res[0].value, 100);
      notEqual(res[0].timestamp, undefined);
    });

    it("пише AO через fake iface", async () => {
      let sent = null;
      const iface = fakeIface((req, cb) => {
        sent = req;
        const echo = Buffer.alloc(2);
        echo.writeUInt16BE(req.data, 0);
        cb(null, echo);
      });
      const res = await driver.setRegPromise({
        iface,
        devAddr: 71,
        regName: "AO",
        value: 100,
      });
      equal(sent.FC, 6);
      equal(sent.addr, 0x400f);
      equal(sent.data, 0xffff);
      equal(res.value, 100);
    });
  });
}); // describe driver's registers test
