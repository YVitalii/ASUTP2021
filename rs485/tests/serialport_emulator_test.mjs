// @vitest-environment node
import { describe, it, expect } from "vitest";
import { createRequire } from "module";

const require = createRequire(import.meta.url);
const SerialPortEmulator = require("../serialport_emulator.js");
const { getCRC, testCRC } = require("../../tools/CRC.js");

function rtu(bytes) {
  const payload = Buffer.from(bytes);
  return Buffer.concat([payload, getCRC(payload)]);
}

function waitData(port) {
  return new Promise((resolve) => port.once("data", resolve));
}

function openPort(port) {
  return new Promise((resolve, reject) => {
    port.open((err) => (err ? reject(err) : resolve()));
  });
}

function closePort(port) {
  return new Promise((resolve, reject) => {
    port.close((err) => (err ? reject(err) : resolve()));
  });
}

describe("serialport_emulator", () => {
  it("з autoOpen=false порт спочатку закритий", () => {
    const port = new SerialPortEmulator("fake", {
      baudRate: 2400,
      autoOpen: false,
    });

    expect(port.isOpen).toBe(false);
  });

  it("open і close змінюють isOpen і викликають callback", async () => {
    const port = new SerialPortEmulator("fake", {
      baudRate: 2400,
      autoOpen: false,
    });

    await openPort(port);
    expect(port.isOpen).toBe(true);

    await closePort(port);
    expect(port.isOpen).toBe(false);
  });

  it("write на закритому порту дає подію error", async () => {
    const port = new SerialPortEmulator("fake", {
      baudRate: 2400,
      autoOpen: false,
    });
    const error = new Promise((resolve) => port.on("error", resolve));

    expect(port.write(Buffer.from([1, 3]))).toBe(false);
    expect((await error).message).toBe("Port is not open");
  });

  it("receive передає байти слухачу data", async () => {
    const port = new SerialPortEmulator("fake", {
      baudRate: 2400,
      autoOpen: false,
    });
    await openPort(port);

    const received = new Promise((resolve) => port.on("data", resolve));
    port.receive(Buffer.from([0x01, 0x03, 0x02, 0x00, 0x07]));

    expect(await received).toEqual(Buffer.from([0x01, 0x03, 0x02, 0x00, 0x07]));
    await closePort(port);
  });

  it("write на відкритому порту дає подію write", async () => {
    const port = new SerialPortEmulator("fake", {
      baudRate: 2400,
      autoOpen: false,
    });
    await openPort(port);

    const written = new Promise((resolve) => port.on("write", resolve));
    const frame = Buffer.from([0x01, 0x03, 0x00, 0x00, 0x00, 0x01]);
    expect(port.write(frame)).toBe(true);

    expect(await written).toEqual(frame);
    await closePort(port);
  });

  it("addDevice ставить симулятор на шину за addr", () => {
    const port = new SerialPortEmulator("fake", {
      baudRate: 2400,
      autoOpen: false,
    });
    const device = { addr: 2, send() {} };

    port.addDevice(device);

    expect(port.devices[2]).toBe(device);
  });

  it("write читає регістр приладу і повертає кадр FC=3", async () => {
    const port = new SerialPortEmulator("fake", {
      baudRate: 2400,
      autoOpen: false,
    });
    await openPort(port);
    port.addDevice({
      addr: 2,
      send(pdu) {
        expect(Buffer.from(pdu)).toEqual(
          Buffer.from([0x03, 0x00, 0x00, 0x00, 0x01]),
        );
        return Buffer.from([0x00, 0x07]);
      },
    });

    const received = waitData(port);
    port.write(rtu([0x02, 0x03, 0x00, 0x00, 0x00, 0x01]));
    const res = await received;

    expect(testCRC(res)).toBe(true);
    expect(res.subarray(0, res.length - 2)).toEqual(
      Buffer.from([0x02, 0x03, 0x02, 0x00, 0x07]),
    );
    await closePort(port);
  });

  it("write FC=6 повертає ехо запиту", async () => {
    const port = new SerialPortEmulator("fake", {
      baudRate: 2400,
      autoOpen: false,
    });
    await openPort(port);
    port.addDevice({
      addr: 2,
      send() {},
    });

    const req = rtu([0x02, 0x06, 0x00, 0x00, 0x00, 0x11]);
    const received = waitData(port);
    port.write(req);
    const res = await received;

    expect(res).toEqual(req);
    await closePort(port);
  });

  it("помилка приладу повертає кадр FC+0x80", async () => {
    const port = new SerialPortEmulator("fake", {
      baudRate: 2400,
      autoOpen: false,
    });
    await openPort(port);
    port.addDevice({
      addr: 2,
      send() {
        const err = new Error("Не вірна адреса регістру");
        err.buffer = Buffer.from([0x83, 0x00, 0x02]);
        throw err;
      },
    });

    const received = waitData(port);
    port.write(rtu([0x02, 0x03, 0x00, 0x10, 0x00, 0x01]));
    const res = await received;

    expect(testCRC(res)).toBe(true);
    expect(res.subarray(0, res.length - 2)).toEqual(
      Buffer.from([0x02, 0x83, 0x00, 0x02]),
    );
    await closePort(port);
  });
});

