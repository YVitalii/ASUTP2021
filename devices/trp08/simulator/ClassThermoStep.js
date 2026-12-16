class ClassThermoStep {
  /**
   *
   * @param {*} props
   * @property {String} props.id - id кроку
   * @property {String} props.ln - заголовок для логування
   * @property {Object} props.regs - регістри кроку
   * @property {Number} props.regs.tT - цільова температура
   * @property {Object} props.regs.dT={min:-2, max:null} - відхилення від цілі; null = межа не задана
   * @property {Number} props.startTime - час початку кроку
   * @property {Number} props.lastChangeTime - час останньої зміни this.state
   * @property {Object} props.regulator - регулятор кроку
   * @property {Number} props.period = 0 - сек, крок модельного часу; 0 = реальний годинник
   */

  constructor(props = {}) {
    const regs = props.regs && typeof props.regs === "object" ? props.regs : {};
    this.regs = {
      tT: typeof regs.tT == "number" ? regs.tT : 0,
      dT: this.normalizeDT(regs.dT),
    };
    this.startTime = typeof props.startTime == "number" ? props.startTime : 0;
    this.regulator = props.regulator ? props.regulator : null;
    this.period = typeof props.period == "number" ? props.period : 0;
    this.timer = 0; // мс, час роботи кроку
    this.state = "waiting"; // waiting, going, stopped, finish, error
    this.PV = 0; // process value, поточна температура
    this.processValue = 0;
    this.msg = "";
  }

  /**
   * Доповнює dT значеннями за замовчуванням.
   * Пропущена або порожня межа береться з base, інакше min=-2, max=null.
   */
  normalizeDT(dT, base = { min: null, max: null }) {
    const source = dT && typeof dT === "object" ? dT : {};
    const pick = (value, fallback) => {
      if (value === undefined || value === null) return fallback;
      const n = Number(value);
      return Number.isFinite(n) ? n : fallback;
    };
    return {
      min: pick(source.min, base.min),
      max: pick(source.max, base.max),
    };
  }

  get state() {
    return this._state;
  }

  set state(value) {
    this._state = value;
    this.lastChangeTime = Date.now();
  }

  get lastChangeTime() {
    return this._lastChangeTime;
  }

  set lastChangeTime(value) {
    const time = Number(value);
    this._lastChangeTime = Number.isFinite(time) ? time : Date.now();
  }

  error(description) {
    this.state = "error";
    throw new Error(description);
  }

  start() {
    if (this.regulator == null) this.error("Regulator not defined");
    this.startTime = Date.now();
    this.timer = 0;
    this.state = "going";
    this.regulator.start();
  }

  calculate() {
    this.timer =
      this.period > 0
        ? this.timer + this.period * 1000
        : Date.now() - this.startTime;

    this.PV = Number(this.regulator.processValue);
    this.processValue = this.PV;
    if (this.regs.dT.max != null) {
      const limit = this.regs.tT + this.regs.dT.max;
      if (this.PV >= limit) {
        this.error(
          `Over heating: currentT=${this.PV} > ${limit} [tT=${this.regs.tT}; dT.max=${this.regs.dT.max}]`,
        );
      }
    }
  }

  stop() {
    if (this.regulator) this.regulator.stop();
    this.state = "stopped";
    return true;
  }
}

module.exports = ClassThermoStep;
