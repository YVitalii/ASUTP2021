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

  async start(regs = {}) {
    if (this.regulator == null) throw new Error("Regulator not defined");
    this.takeRegs(regs);

    this.H = regs.H !== undefined ? Number(regs.H) : 0;
    this.errH = regs.errH !== undefined ? Number(regs.errH) : 0;
    if (!Number.isFinite(this.H) || this.H < 0)
      throw new Error("H must be a finite number >= 0");
    if (!Number.isFinite(this.errH) || this.errH < 0)
      throw new Error("errH must be a finite number >= 0");

    if (regs.startT !== undefined) this.startT = Number(regs.startT);
    else if (Number.isFinite(Number(this.regulator.processValue)))
      this.startT = Number(this.regulator.processValue);
    else this.startT = Number(await this.regulator.getPV());
    if (!Number.isFinite(this.startT))
      throw new Error("startT must be a finite number");

    const durationMs = this.H * 60000;
    this.linearFunction = new ClassLinearFunction({
      x1: 0,
      y1: this.startT,
      x2: durationMs,
      y2: this.regs.tT,
    });
    this.setPoint = this.startT;
    this.regulator.setPoint = this.startT;

    await super.start(regs);

    while (this.state === "going") {
      await this.calculate();
    }
    this.endTime = Date.now();
    return this.state === "finish";
  }

  async calculate() {
    if (this.state !== "going") return false;

    this.timer =
      this.period > 0
        ? this.timer + this.period * 1000
        : Date.now() - this.startTime;

    const goal = this.regs.tT;
    const elapsed = this.H > 0 ? Math.min(this.timer, this.H * 60000) : 0;
    let setPoint = this.linearFunction.get(elapsed);
    setPoint = this.startT <= goal ? Math.min(setPoint, goal) : Math.max(setPoint, goal);
    this.setPoint = setPoint;
    this.regulator.setPoint = setPoint;

    await this.regulator.calculate();
    if (this.state !== "going") return false;

    const pv = Number(await this.regulator.getPV());
    this.processValue = pv;

    const reached =
      this.startT <= goal
        ? pv >= goal + this.regs.dT.min
        : pv <= goal + this.regs.dT.max;
    if (reached) {
      this.state = "finish";
      return true;
    }

    if (this.errH > 0 && this.timer > (this.H + this.errH) * 60000) {
      this.state = "error";
      this.msg = "Time is over";
      return false;
    }
    return true;
  }
}

module.exports = HeatingStep;
