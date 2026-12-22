const ThermoRegulator = require("../../simpleThermoRegulator/ThermoRegulator.js");
const defaultFurnace = require("../../furnaceModel/defaultFurnace.js");
const createRs485Map = require("./rs485_map.js");

/**
 * Симулятор ТРП-08: зв'язує терморегулятор із моделлю печі.
 */
class Trp08Simulator {
  /**
   * @param {Object} [props={}]
   * @param {String} props.id
   * @param {String} props.homeDir - тека файлу налаштувань регулятора
   * @param {Number} props.addr - адреса приладу в мережі RS485
   * @param {Object|null} [props.furnaceModel=null] - модель печі; null → defaultFurnace()
   * @param {Number} [props.maxT=450] - межа перегріву, °C; регулятор → модель печі
   * @param {Number} [props.period=2] - період розрахунку, с
   */
  constructor(props = {}) {
    this.addr = props.addr;
    const furnacePeriod =
      props.furnaceModel &&
      typeof props.furnaceModel.period == "number" &&
      Number.isFinite(props.furnaceModel.period)
        ? props.furnaceModel.period
        : undefined;
    this.period =
      typeof props.period == "number" && Number.isFinite(props.period)
        ? props.period
        : furnacePeriod != undefined
          ? furnacePeriod
          : 2;
    this.maxT =
      typeof props.maxT == "number" && Number.isFinite(props.maxT)
        ? props.maxT
        : 450;
    this.furnaceModel =
      props.furnaceModel == null
        ? defaultFurnace({ period: this.period, maxT: this.maxT })
        : props.furnaceModel;
    if (this.furnaceModel.period != this.period) {
      if (typeof this.furnaceModel.setPeriod == "function") {
        this.furnaceModel.setPeriod(this.period);
      } else {
        this.furnaceModel.period = this.period;
        if (this.furnaceModel.model) this.furnaceModel.model.period = this.period;
      }
    }
    this.thermoRegulator = new ThermoRegulator({
      id: props.id,
      homeDir: props.homeDir,
      maxT: this.maxT,
      period: this.period,
      getPV: async () => this.furnaceModel.getT(),
      setOut: async (power) => this.furnaceModel.setHeatingPower(power),
    });
    if (typeof this.furnaceModel.setMaxT == "function") {
      this.furnaceModel.setMaxT(this.thermoRegulator.maxT);
    } else {
      this.furnaceModel.maxT = this.thermoRegulator.maxT;
    }
    this.u = 0;
    this.rs485_map = createRs485Map(this);
  }

  /**
   * Запит до приладу: [functionN, regN_H, regN_L, data_H, data_L]
   * FC=3 читає регістр, FC=6 записує data_H/data_L.
   * @param {Buffer|Uint8Array|Number[]} buffer
   * @returns {Buffer|undefined}
   */
  send(buffer) {
    const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    const fc = buf[0];
    const addr = buf.readUInt16BE(1);
    const reg = this.rs485_map[addr];

    if (reg == undefined) {
      const err = new Error("Не вірна адреса регістру");
      err.buffer = Buffer.from([fc + 0x80, 0x00, 0x02]);
      throw err;
    }

    if (fc == 3) return reg.get();
    if (fc == 6) return reg.set(buf.subarray(3, 5));

    const err = new Error(`Функція ${fc} не підтримується`);
    err.buffer = Buffer.from([fc + 0x80, 0x00, 0x01]);
    throw err;
  }

  /**
   * Один крок: спочатку модель печі, потім терморегулятор.
   * Вихідну потужність дає регулятор.
   */
  async calculate() {
    this.furnaceModel.calculate();
    try {
      await this.thermoRegulator.calculate();
    } catch (err) {
      this.thermoRegulator.stop("error");
      await this.thermoRegulator.setOut(0);
      throw err;
    }
    await this.thermoRegulator.setOut(this.thermoRegulator.regulator.getOutput());
  }
}

module.exports = Trp08Simulator;
