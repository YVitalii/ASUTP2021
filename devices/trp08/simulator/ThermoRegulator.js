const path = require("path");
const loadConfigSync = require("../../../tools/loadConfigSync.js");
const ClassGeneral = require("../../../ClassGeneral.js");
const PID = require("../../../controllers/PID/ClassPIDregulator.js");
const POS = require("../../../controllers/POS/ClassPOSregulator.js");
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
   * @param {Number} [props.maxT=450] - максимальна температура шкали ПІД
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
      getPV: this.getPV,
      setOutput: this.setOut,
      inputRange: { min: 0, max: this.maxT },
    });
    this.pid.autoCalculation = false;

    this.poz = new POS({
      id: "poz",
      getPV: this.getPV,
      setOutput: this.setOut,
      autoCalculate: false,
    });

    if (this.period != null) {
      this.pid.period = this.period * 1000;
      this.poz.period = this.period * 1000;
    }

    this.regulator = this.pid;
    this.currentStep = null; // null → heating → holding → null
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
}

module.exports = ThermoRegulator;
