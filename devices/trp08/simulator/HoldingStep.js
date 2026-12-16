const ClassThermoStep = require("./ClassThermoStep");

class HoldingStep extends ClassThermoStep {
  /**
   * @param {*} props
   * @property {Number} props.Y - хв, час витримки
   */
  constructor(props) {
    super(props);
    this.Y = 0;
    this.setPoint = 0;
  }

  start(regs = {}) {
    if (this.regulator == null) this.error("Regulator not defined");
    if (regs.tT !== undefined && Number.isFinite(Number(regs.tT)))
      this.regs.tT = Number(regs.tT);
    if (regs.dT && typeof regs.dT === "object")
      this.regs.dT = this.normalizeDT(regs.dT, this.regs.dT);

    this.Y = regs.Y !== undefined ? Number(regs.Y) : 0;
    if (!Number.isFinite(this.Y) || this.Y < 0)
      this.error("Y must be a finite number >= 0");

    if (
      regs.tT !== undefined &&
      Number.isFinite(Number(regs.tT)) &&
      Number(regs.tT) != this.regulator.setPoint
    ) {
      this.setPoint = this.regs.tT;
      this.regulator.setPoint = this.regs.tT;
    }

    super.start();
  }

  calculate() {
    if (this.state !== "going") return false;

    super.calculate();
    if (this.state !== "going") return false;

    const min = this.regs.dT.min;
    if (min != null && this.PV < this.regs.tT + min) {
      const limit = this.regs.tT + min;
      this.error(
        `Low temperature: currentT=${this.PV} < ${limit} [tT=${this.regs.tT}; dT.min=${min}]`,
      );
    }

    if (this.timer >= this.Y * 60000) {
      this.state = "finish";
      return true;
    }
    return true;
  }
}

module.exports = HoldingStep;
