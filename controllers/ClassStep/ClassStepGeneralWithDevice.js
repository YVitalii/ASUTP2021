const ClassStepGeneral = require("./ClassStepGeneral.js");

/**
 * Загальний клас кроку, який керує приладом через this.device.
 * @extends ClassStepGeneral
 */
class ClassStepGeneralWithDevice extends ClassStepGeneral {
  /**
   * @param {Object} props
   * @property {Object} props.device менеджер приладу з функцією setRegister
   */
  constructor(props = {}) {
    super(props);

    const device = props.device;
    if (device == null || typeof device !== "object") {
      throw new Error(
        this.ln +
          "props.device must be an object, but received: " +
          (device === null ? "null" : typeof device),
      );
    }
    if (typeof device.setRegister !== "function") {
      throw new Error(
        this.ln +
          "device.setRegister must be a function, but received: " +
          typeof device.setRegister,
      );
    }

    this.device = device;
  }
}

module.exports = ClassStepGeneralWithDevice;
