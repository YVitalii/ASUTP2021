const ClassThermoStep = require("./ClassThermoStep");

const ClassLinearFunction =
  require("../../../tools/general.js").ClassLinearFunction;

class HeatingStep extends ClassThermoStep {
  /**
   *
   * @param {*} props
   * @property {Number} props.H - хв, час нагрівання (0 — максимально швидко)
   * @property {Number} props.errH=0 - хв, запас часу; 0 — не контролювати перевищення
   * @property {Number} props.startT = 0 - початкова температура
   */
  constructor(props) {
    super(props);
    this.H = 0;
    this.startT = 0;
    this.linearFunction = null;
    this.errH = 0;
    this.setPoint = 0;
  }

  start(regs = {}) {
    if (this.regulator == null) this.error("Regulator not defined");
    if (regs.tT !== undefined && Number.isFinite(Number(regs.tT)))
      this.regs.tT = Number(regs.tT);
    if (regs.dT && typeof regs.dT === "object")
      this.regs.dT = this.normalizeDT(regs.dT, this.regs.dT);

    this.H = regs.H !== undefined ? Number(regs.H) : 0;
    this.errH = regs.errH !== undefined ? Number(regs.errH) : 0;
    if (!Number.isFinite(this.H) || this.H < 0)
      this.error("H must be a finite number >= 0");
    if (!Number.isFinite(this.errH) || this.errH < 0)
      this.error("errH must be a finite number >= 0");

    if (regs.startT !== undefined) this.startT = Number(regs.startT);
    else this.startT = Number(this.regulator.processValue);
    if (!Number.isFinite(this.startT))
      this.error("startT must be a finite number");

    const durationMs = this.H * 60000;
    this.linearFunction = new ClassLinearFunction({
      x1: 0,
      y1: this.startT,
      x2: durationMs,
      y2: this.regs.tT,
    });
    this.setPoint = this.startT;
    this.regulator.setPoint = this.startT;

    super.start();
  }

  calculate() {
    if (this.state !== "going") return false;

    super.calculate();
    if (this.state !== "going") return false;

    const goal = this.regs.tT;
    const elapsed = this.H > 0 ? Math.min(this.timer, this.H * 60000) : 0;
    let setPoint = this.linearFunction.get(elapsed);
    setPoint =
      this.startT <= goal ? Math.min(setPoint, goal) : Math.max(setPoint, goal);
    this.setPoint = setPoint;
    this.regulator.setPoint = setPoint;

    super.calculate();
    if (this.state !== "going") return false;
    const pv = this.PV;

    const min = this.regs.dT.min;
    const max = this.regs.dT.max;
    const reached =
      this.startT <= goal
        ? Number.isFinite(min) && pv >= goal + min
        : Number.isFinite(max) && pv <= goal + max;
    if (reached) {
      this.state = "finish";
      return true;
    }

    if (this.errH > 0 && this.timer > (this.H + this.errH) * 60000)
      this.error("Time is over");
    return true;
  }
}

module.exports = HeatingStep;
