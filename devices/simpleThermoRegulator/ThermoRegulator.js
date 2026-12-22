const path = require("path");
const loadConfigSync = require("../../tools/loadConfigSync.js");
const ClassGeneral = require("../../ClassGeneral.js");
const PID = require("../../controllers/PID/ClassPIDregulator.js");
const POS = require("../../controllers/POS/ClassPOSregulator.js");
const HeatingStep = require("./HeatingStep");
const HoldingStep = require("./HoldingStep");
const { buildRegs, defaultRegs } = require("./ThermoRegulator_Regs");

class ThermoRegulator extends ClassGeneral {
  /**
   * @param {Object} [props={}]
   * @param {String} props.id - ідентифікатор, обов'язковий
   * @param {Object} [props.header] - назва {ua,en,ru}; інакше «Терморегулятор»
   * @param {String} [props.ln] - заголовок логера, інакше id + "::"
   * @param {String} props.homeDir - тека файлу налаштувань ${id}.cfg
   * @param {async Function} props.getPV - поточна температура
   * @param {async Function} props.setOut - встановити потужність
   * @param {Number} [props.maxT=450] - межа перегріву, °C; шкала ПІД −10…maxT*1.01
   * @param {Number|null} [props.period=null] - с, період розрахунку; null = не задавати
   */
  constructor(props = {}) {
    super({
      ...props,
      header: props.header || {
        ua: "Терморегулятор",
        en: "Thermoregulator",
        ru: "Терморегулятор",
      },
    });

    if (typeof props.homeDir !== "string" || props.homeDir.trim() === "")
      throw new Error("homeDir must be defined");
    if (typeof props.getPV !== "function")
      throw new Error("getPV() function is not defined");
    if (typeof props.setOut !== "function")
      throw new Error("setOut() function is not defined");

    this.homeDir = path.resolve(props.homeDir);

    this.getPV = props.getPV;
    this.setOut = props.setOut;
    this.maxT =
      typeof props.maxT == "number" && Number.isFinite(props.maxT)
        ? props.maxT
        : 450;
    this.period =
      typeof props.period == "number" && Number.isFinite(props.period)
        ? props.period
        : null;

    this.pid = new PID({
      id: "pid",
      ln: this.id + "_PID::",
      inputRange: { min: -10, max: this.maxT * 1.01 },
    });

    this.poz = new POS({
      id: "poz",
      ln: this.id + "_POS::",
    });

    this.regulator = this.pid;
    this.activeStep = null; // null → heating → holding → null
    this.state = "waiting"; // waiting, heating, holding, error, finished
    buildRegs(this);
    this._loadCfg();

    const stepProps = {
      regulator: this.regulator,
      period: this.period == null ? 0 : this.period,
    };
    this.heatingStep = new HeatingStep(stepProps);
    this.holdingStep = new HoldingStep(stepProps);
    this.heatingStep.id = "heating";
    this.holdingStep.id = "holding";
  }

  _applyRegs(values) {
    for (const key of Object.keys(defaultRegs())) {
      if (values[key] !== undefined) this.regs[key] = values[key];
    }
  }

  _loadCfg() {
    const file = path.join(this.homeDir, `${this.id}.cfg`);
    const loaded = loadConfigSync(file, defaultRegs());
    const values = defaultRegs();
    for (const key of Object.keys(values)) {
      if (loaded[key] !== undefined) values[key] = loaded[key];
    }
    this._applyRegs(values);
  }

  start() {
    this.regulator.setRegs(this.regs);
    this.regulator.start();
    if (this.state != "waiting") this.stop();
    this.state = "heating";
    this.regulator.processValue = this.regs.T;
    this.activeStep = this.heatingStep;
    this.activeStep.start(this.regs);
  }

  stop(state = "waiting") {
    if (this.activeStep && typeof this.activeStep.stop === "function")
      this.activeStep.stop();
    if (this.regulator) this.regulator.stop();
    this.activeStep = null;
    this.state = state;
  }

  error(description) {
    this.stop("error");
    throw new Error(description);
  }

  async calculate() {
    this.regs.T = await this.getPV();
    if (this.regs.T > this.regs.maxT) this.error("Over heating");
    if (
      this.state === "waiting" ||
      this.state === "error" ||
      this.state === "finished"
    )
      return;

    const stepState = this.activeStep && this.activeStep.state;
    if (stepState === "finish" || stepState === "finished") {
      if (this.state === "heating") {
        this.state = "holding";
        this.activeStep = this.holdingStep;
        this.activeStep.start(this.regs);
      } else this.stop("finished");
    }

    if (this.activeStep && this.activeStep.state === "going") {
      await this.regulator.calculate(this.regs.T);
      try {
        this.activeStep.calculate();
        this.regs.timer = this.activeStep.timer;
      } catch (err) {
        this.stop("error");
      }
    }
  }

  getState() {
    const reg = this.regulator;
    return {
      ...this.regs,
      output: reg.output ?? 0,
      qp: reg.qp ?? 0,
      qi: reg.qi ?? 0,
      qt: reg.qt ?? 0,
      state: this.state,
    };
  }
}

module.exports = ThermoRegulator;
