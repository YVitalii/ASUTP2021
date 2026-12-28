/**
 * Локальний API для `npm run dev:vue:maxpro`.
 * Відповідає на /entity/devices/:id/... через менеджер і емулятор,
 * без зовнішнього сервера на порту 3033.
 */
const express = require("express");
const Manager = require("../manager.js");
const createRouter = require("../routes/index.js");

function word(value) {
  const buf = Buffer.alloc(2);
  buf.writeUInt16BE(value & 0xffff, 0);
  return buf;
}

function pdu(req) {
  const head = Buffer.alloc(3);
  head[0] = req.FC;
  head.writeUInt16BE(req.addr, 1);
  if (req.FC === 3) {
    const count = Buffer.alloc(2);
    count.writeUInt16BE(Number(req.data) || 1, 0);
    return Buffer.concat([head, count]);
  }
  if (req.FC === 6) {
    return Buffer.concat([head, word(Number(req.data) || 0)]);
  }
  throw new Error(`FC ${req.FC} is not supported by the preview`);
}

function createDevice(id, addr) {
  let emulator = null;
  const iface = {
    id: "maxpro-preview",
    isOpened: true,
    addDevice(device) {
      emulator = device;
    },
    send(req, cb) {
      try {
        if (!emulator) {
          cb(new Error("emulator is not ready"));
          return;
        }
        const data = emulator.send(pdu(req));
        if (req.FC === 6) {
          cb(null, word(Number(req.data) || 0));
          return;
        }
        cb(null, data);
      } catch (error) {
        cb(error);
      }
    },
  };

  const device = new Manager({
    iface,
    addr,
    id,
    emulation: true,
    emulatorSettings: { SN: 645000 + addr },
  });
  for (const key of ["AI", "AO", "DI", "DO"]) {
    device.regs[key].obsolescence = 0;
  }
  return device;
}

function createPreviewApp() {
  const app = express();
  app.use(express.json());
  const device = createDevice("flowN2", 71);
  app.use("/entity/devices/flowN2", createRouter(device));
  return app;
}

module.exports = { createPreviewApp, createDevice };
