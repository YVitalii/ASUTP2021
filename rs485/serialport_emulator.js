const EventEmitter = require("events");
const { getCRC, testCRC } = require("../tools/CRC.js");

/**
 * Підміна serialport для class_RS485_iface_real.js.
 * Має конструктор, isOpen, on, open, write і close.
 * На шині лежать симулятори: devices[addr] = device.simulator.
 */
class SerialPortEmulator extends EventEmitter {
  /**
   * @param {String} path - ім'я порту, наприклад "fake"
   * @param {Object} [options={}]
   * @param {Boolean} [options.autoOpen=true]
   * @param {Number} [options.responseDelay=0] - мс до відповіді приладу
   * @param {Function} [openCallback]
   */
  constructor(path, options = {}, openCallback) {
    super();
    if (typeof options === "function") {
      openCallback = options;
      options = {};
    }
    if (!path) throw new Error("Port path is required");

    this.path = path;
    this.baudRate = options.baudRate;
    this.responseDelay =
      typeof options.responseDelay == "number" ? options.responseDelay : 0;
    this.isOpen = false;
    this.devices = {};

    if (options.autoOpen !== false) this.open(openCallback);
  }

  /**
   * Ставить симулятор на шину за його addr.
   * @param {Object} device_simulator
   * @param {Number} device_simulator.addr - адреса приладу в мережі RS485
   * @param {Function} device_simulator.send
   */
  addDevice(device_simulator) {
    if (device_simulator == null || typeof device_simulator.send != "function")
      throw new Error("device simulator must have send()");
    if (device_simulator.addr == undefined)
      throw new Error("device simulator must have addr");
    this.devices[device_simulator.addr] = device_simulator;
  }

  /**
   * @param {Function} [cb] cb(err)
   */
  open(cb) {
    if (this.isOpen) {
      const err = new Error("Port is already open");
      if (typeof cb === "function") process.nextTick(() => cb(err));
      return this;
    }
    this.isOpen = true;
    this.emit("open");
    if (typeof cb === "function") process.nextTick(() => cb(null));
    return this;
  }

  /**
   * @param {Function} [cb] cb(err)
   */
  close(cb) {
    if (!this.isOpen) {
      const err = new Error("Port is not open");
      if (typeof cb === "function") process.nextTick(() => cb(err));
      return this;
    }
    this.isOpen = false;
    this.emit("close");
    if (typeof cb === "function") process.nextTick(() => cb(null));
    return this;
  }

  /**
   * Кадр майстра: [addr, FC, ..., crc_L, crc_H]
   * @param {Buffer|String} data
   * @param {String|Function} [encoding]
   * @param {Function} [cb] cb(err)
   * @returns {Boolean}
   */
  write(data, encoding, cb) {
    if (typeof encoding === "function") {
      cb = encoding;
      encoding = undefined;
    }
    if (!this.isOpen) {
      const err = new Error("Port is not open");
      this.emit("error", err);
      if (typeof cb === "function") process.nextTick(() => cb(err));
      return false;
    }
    const buf = Buffer.isBuffer(data)
      ? data
      : Buffer.from(String(data), encoding);
    this.emit("write", buf);
    this.dispatch(buf);
    if (typeof cb === "function") process.nextTick(() => cb(null));
    return true;
  }

  /**
   * Знаходить прилад за адресою кадру і віддає йому PDU без адреси та CRC.
   * @param {Buffer} buffer
   */
  dispatch(buffer) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 4) return;
    if (!testCRC(buffer)) return;

    const addr = buffer[0];
    const dev = this.devices[addr];
    if (dev == undefined) {
      new Error("Device not defined!!!");
      return;
    }

    const pdu = buffer.subarray(1, buffer.length - 2);
    let res;
    try {
      const data = dev.send(pdu);
      res = this.buildResponse(buffer, data);
    } catch (err) {
      if (!err || !err.buffer) return;
      res = this.withCRC(Buffer.from([addr, ...err.buffer]));
    }

    setTimeout(() => {
      if (this.isOpen) this.emit("data", res);
    }, this.responseDelay);
  }

  /**
   * FC=3: [addr, FC, count, data..., crc]
   * FC=6: ехо запиту
   * @param {Buffer} req
   * @param {Buffer|undefined} data
   * @returns {Buffer}
   */
  buildResponse(req, data) {
    const addr = req[0];
    const fc = req[1];
    if (fc == 6) return Buffer.from(req);

    const payload = Buffer.isBuffer(data) ? data : Buffer.from(data || []);
    return this.withCRC(Buffer.from([addr, fc, payload.length, ...payload]));
  }

  withCRC(payload) {
    return Buffer.concat([payload, getCRC(payload)]);
  }

  /**
   * Відповідь віртуального приладу. Інтерфейс отримує її як подію "data".
   * @param {Buffer|Uint8Array|Number[]} data
   */
  receive(data) {
    if (!this.isOpen) {
      this.emit("error", new Error("Port is not open"));
      return;
    }
    this.emit("data", Buffer.isBuffer(data) ? data : Buffer.from(data));
  }
}

module.exports = SerialPortEmulator;
