const os = require("os");
const Trp08Simulator = require("../simulator/trp08_simulator.js");

/**
 * Емулятор ТРП-08 для менеджера з теки devices/trp08.
 * props.furnace=null → симулятор створює типову модель печі.
 */
class Emulator extends Trp08Simulator {
  /**
   * @param {Object} props
   * @param {Number} props.addr
   * @param {String} props.id
   * @param {Object|null} [props.furnace=null]
   */
  constructor(props = {}) {
    super({
      addr: props.addr,
      id: props.id,
      homeDir: props.homeDir || os.tmpdir(),
      furnaceModel: props.furnace == null ? null : props.furnace,
      maxT: props.maxT,
      period: props.period,
    });
    this.id = props.id;
    this.furnace = this.furnaceModel;
  }
}

module.exports = Emulator;
