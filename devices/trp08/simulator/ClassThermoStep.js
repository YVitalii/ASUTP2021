class ClassThermoStep {
  /**
   *
   * @param {*} props
   * @property {String} props.id - id кроку
   * @property {String} props.ln - заголовок для логування
   * @property {Object} props.regs - регістри кроку
   * @property {Number} props.regs.tT - цільова температура
   * @property {Number} props.regs.dT={min: -5, max: 5} - границі коридору температури
   * @property {Number} props.startTime - час початку кроку
   * @property {Number} props.endTime - час закінчення кроку
   * @property {Object} props.regulator - регулятор кроку
   * @property {Number} props.period = 0 - сек, крок модельного часу; 0 = реальний годинник
   */

  constructor(props = {}) {
    const regs = props.regs && typeof props.regs === "object" ? props.regs : {};
    this.regs = {
      tT: typeof regs.tT == "number" ? regs.tT : 0,
      dT:
        regs.dT && typeof regs.dT == "object"
          ? { min: Number(regs.dT.min), max: Number(regs.dT.max) }
          : { min: -5, max: 5 },
    };
    this.startTime = typeof props.startTime == "number" ? props.startTime : 0;
    this.endTime = null;
    this.regulator = props.regulator ? props.regulator : null;
    this.period = typeof props.period == "number" ? props.period : 0;
    this.timer = 0; // мс, час роботи кроку
    this.state = "waiting"; // waiting, going, stopped, finish, error
    this.processValue = 0;
    this.msg = "";
  }

  /**
   * Переносить оперативні регістри в крок і, якщо регулятор вміє, в ПІД.
   * o → kp, ti → ki, td → kd.
   */
  takeRegs(regs = {}) {
    if (!regs || typeof regs !== "object") return;
    if (regs.tT !== undefined && Number.isFinite(Number(regs.tT)))
      this.regs.tT = Number(regs.tT);
    if (regs.dT && typeof regs.dT === "object") {
      const min =
        regs.dT.min !== undefined ? Number(regs.dT.min) : this.regs.dT.min;
      const max =
        regs.dT.max !== undefined ? Number(regs.dT.max) : this.regs.dT.max;
      this.regs.dT = { min, max };
    }
    if (this.regulator && typeof this.regulator.setParams === "function") {
      const params = {};
      if (regs.o !== undefined) params.kp = Number(regs.o);
      if (regs.ti !== undefined) params.ki = Number(regs.ti);
      if (regs.td !== undefined) params.kd = Number(regs.td);
      if (Object.keys(params).length) this.regulator.setParams(params);
    }
  }

  async start(regs = {}) {
    if (this.regulator == null) throw new Error("Regulator not defined");
    this.takeRegs(regs);
    this.startTime = Date.now();
    this.endTime = null;
    this.timer = 0;
    this.state = "going";
    this.regulator.start();
  }

  async calculate() {
    throw new Error("Not implemented");
  }

  async stop() {
    this.endTime = Date.now();
    if (this.regulator) this.regulator.stop();
    this.state = "stopped";
    return true;
  }
}

module.exports = ClassThermoStep;
