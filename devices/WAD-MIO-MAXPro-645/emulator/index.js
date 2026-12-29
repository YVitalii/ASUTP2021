const createRs485Map = require("./rs485_map.js");

/**
 * Емулятор WAD-MIO-MAXPro-645.
 * Петля: DI ← DO, AI ← AO. Початкові значення нульові.
 */
class MaxPro645Emulator {
  /**
   * @param {Object} [props={}]
   * @param {String} [props.id]
   * @param {Number} props.addr - адреса приладу в мережі RS485
   * @param {Number} [props.SN] - серійний номер; якщо не задано, випадкове ціле 0...100
   */
  constructor(props = {}) {
    this.id = props.id;
    this.addr = props.addr;
    this.SN =
      typeof props.SN == "number" && Number.isFinite(props.SN)
        ? props.SN
        : Math.floor(Math.random() * 101);
    this.DO = 0;
    this.DI = 0;
    this.AO = 0;
    this.AI = 0;
    this.rs485_map = createRs485Map(this);
  }

  /**
   * Запит до приладу: [FC, reg_H, reg_L, ...]
   * FC=3 читає count регістрів, FC=6 записує одне слово.
   * @param {Buffer|Uint8Array|Number[]} buffer
   * @returns {Buffer|undefined}
   */
  send(buffer) {
    const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    const fc = buf[0];
    const addr = buf.readUInt16BE(1);

    if (fc == 3) {
      const count = buf.length >= 5 ? buf.readUInt16BE(3) : 1;
      const parts = [];
      for (let i = 0; i < count; i++) {
        const reg = this.rs485_map[addr + i];
        if (reg == undefined) {
          const err = new Error("Не вірна адреса регістру");
          err.buffer = Buffer.from([fc + 0x80, 0x00, 0x02]);
          throw err;
        }
        parts.push(reg.get());
      }
      return Buffer.concat(parts);
    }

    if (fc == 6) {
      const reg = this.rs485_map[addr];
      if (reg == undefined) {
        const err = new Error("Не вірна адреса регістру");
        err.buffer = Buffer.from([fc + 0x80, 0x00, 0x02]);
        throw err;
      }
      try {
        reg.set(buf.subarray(3, 5));
      } catch (error) {
        if (!error.buffer) {
          error.buffer = Buffer.from([fc + 0x80, 0x00, 0x02]);
        }
        throw error;
      }
      return;
    }

    const err = new Error(`Функція ${fc} не підтримується`);
    err.buffer = Buffer.from([fc + 0x80, 0x00, 0x01]);
    throw err;
  }

  /**
   * Один крок петлі: DI повторює DO, AI повторює AO.
   */
  async calculate() {
    this.DI = this.DO;
    this.AI = this.AO;
  }
}

module.exports = MaxPro645Emulator;
