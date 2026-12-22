const os = require("os");
const Trp08Simulator = require("../simulator/trp08_simulator.js");
const Furnace = require("../../furnaceModel/ClassFurnaceModel.js");

/**
 * Емулятор ТРП-08 для менеджера з теки devices/trp08.
 * props.furnace=null → симулятор створює типову модель печі.
 * props.furnace={...} → налаштування конструктора ClassFurnaceModel.
 */
class Emulator extends Trp08Simulator {
  /**
   * @param {Object} props
   * @param {Number} props.addr
   * @param {String} props.id
   * @param {Object|null} [props.furnace=null] - null або налаштування конструктора печі
   * @param {Number} [props.maxT] - межа температури, °C
   */
  constructor(props = {}) {
    super({
      addr: props.addr,
      id: props.id,
      homeDir: props.homeDir || os.tmpdir(),
      furnaceModel: createFurnaceModel(props),
      maxT: props.maxT,
      period: props.period,
    });
    this.id = props.id;
    this.furnace = this.furnaceModel;
    this.setFurnaceName();
  }

  /**
   * Якщо назва моделі печі не прийшла зовні,
   * ставить id=regulator.id+"_fMod" і ln=id+"::".
   */
  setFurnaceName() {
    const furnace = this.furnaceModel;
    if (!furnace) return;
    const hasExternalName =
      (typeof furnace.id == "string" && furnace.id) ||
      (furnace.ln && furnace.ln != "FurnaceModel::");
    if (hasExternalName) return;
    const id = this.thermoRegulator.id + "_fMod";
    furnace.id = id;
    furnace.ln = id + "::";
  }
}

/**
 * null → типова піч у симуляторі.
 * Об'єкт → модель печі з цих налаштувань конструктора.
 */
function createFurnaceModel(props = {}) {
  if (props.furnace == null) return null;
  const settings = props.furnace;
  return new Furnace({
    ...settings,
    period:
      typeof settings.period == "number" ? settings.period : props.period,
    maxT:
      typeof props.maxT == "number" && Number.isFinite(props.maxT)
        ? props.maxT
        : settings.maxT,
  });
}

module.exports = Emulator;
