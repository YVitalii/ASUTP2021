const ClassDevManagerGeneral = require("../classDeviceGeneral/ClassDevManagerGeneral.js");
const driver = require("./driver.js");
const log = require("../../tools/log.js");
const pug = require("pug");
const units = require("../../config.js").units;

const minutes = { ua: `хв`, en: `min`, ru: `мин` };

class ClassManager extends ClassDevManagerGeneral {
  /**
   * @param {Object} props
   * @param {Object} props.iface
   * @param {Number} props.addr
   * @param {String} props.id
   * @param {Number} [props.addT=0]
   * @param {Object} [props.emulator] - налаштування емулятора
   * @param {String} [props.emulator.homeDir]
   * @param {Number} [props.emulator.period]
   * @param {Object|null} [props.emulator.furnace] - null або налаштування конструктора моделі печі
   * @param {Number} [props.emulator.maxT]
   */
  constructor(props = {}) {
    props.driver = driver;
    props.ln = `TRP08-Manager::`;
    props.header = props.header || {
      ua: `ТРП-08`,
      en: `TRP-08`,
      ru: `ТРП-08`,
    };
    props.managerDir = __dirname;
    const emulator = props.emulator || {};
    props.emulator = {
      homeDir: emulator.homeDir,
      period: emulator.period,
      furnace: emulator.furnace == null ? null : emulator.furnace,
      maxT: emulator.maxT,
    };
    super(props);
    this.addT = props.addT ? props.addT : 0;

    this.addRegister([
      {
        id: "T",
        comment: {
          ua: `Поточна температура`,
          en: `Current temperature`,
          ru: `Текущая температура`,
        },
        units: units.degC,
        type: "number",
        min: 0,
        max: 1300,
        readonly: true,
        obsolescence: 10,
      },
      {
        id: "state",
        comment: {
          ua: `Стан приладу`,
          en: `State of device`,
          ru: `Состояние прибора`,
        },
        type: "number",
        obsolescence: 20,
      },
      {
        id: "timer",
        comment: {
          ua: `Час від початку кроку`,
          en: `Step timer`,
          ru: `Время от начала шага`,
        },
        units: minutes,
        type: "timer",
        readonly: true,
        obsolescence: 60,
      },
      {
        id: "regMode",
        comment: {
          ua: `Закон регулювання`,
          en: `Control law`,
          ru: `Закон регулирования`,
        },
        type: "number",
        min: 0,
        max: 3,
        obsolescence: 60,
      },
      {
        id: "tT",
        comment: {
          ua: `Цільова температура`,
          en: `Goal temperature`,
          ru: `Целевая температура`,
        },
        units: units.degC,
        type: "number",
        min: 0,
        max: 1300,
        obsolescence: 60,
      },
      {
        id: "H",
        comment: {
          ua: `Час розігрівання`,
          en: `Heating time`,
          ru: `Время разогрева`,
        },
        units: minutes,
        type: "timer",
        obsolescence: 60,
      },
      {
        id: "Y",
        comment: {
          ua: `Час витримки`,
          en: `Holding time`,
          ru: `Время выдержки`,
        },
        units: minutes,
        type: "timer",
        obsolescence: 60,
      },
      {
        id: "o",
        comment: {
          ua: `Підсилення ПІД або гістерезис`,
          en: `PID gain or hysteresis`,
          ru: `Усиление ПИД или гистерезис`,
        },
        type: "number",
        obsolescence: 60,
      },
      {
        id: "ti",
        comment: {
          ua: `Час інтегрування`,
          en: `Integration time`,
          ru: `Время интегрирования`,
        },
        type: "number",
        obsolescence: 60,
      },
      {
        id: "td",
        comment: {
          ua: `Час диференціювання`,
          en: `Derivative time`,
          ru: `Время дифференцирования`,
        },
        type: "number",
        obsolescence: 60,
      },
      {
        id: "u",
        comment: {
          ua: `Зміщення ПІД`,
          en: `PID offset`,
          ru: `Смещение ПИД`,
        },
        type: "number",
        min: 0,
        max: 99,
        obsolescence: 60,
      },
    ]);

    log("w", this.ln, ` ==> Device was created`);
  }

  getAddT() {
    return this.addT;
  }

  async getT() {
    return this.getRegister("T");
  }

  /** Крок моделі печі та терморегулятора емулятора. */
  async calculate() {
    if (!this.emulator || typeof this.emulator.calculate != "function") return;
    await this.emulator.calculate();
  }

  /**
   * Поточна уставка емулятора, °C.
   * У реальному ТРП-08 такого регістра немає: tT лишається кінцевою ціллю.
   */
  get setPoint() {
    const regulator = this.emulator && this.emulator.thermoRegulator;
    if (!regulator) return null;
    const step = regulator.activeStep;
    if (step && Number.isFinite(Number(step.setPoint))) {
      return Number(step.setPoint);
    }
    const ctrl = regulator.regulator;
    if (ctrl && Number.isFinite(Number(ctrl.realSetPoint))) {
      return Number(ctrl.realSetPoint);
    }
    if (ctrl && Number.isFinite(Number(ctrl.setPoint))) {
      return Number(ctrl.setPoint);
    }
    return Number(regulator.regs.tT);
  }

  parseRegs(regs = {}) {
    const props = {};
    const max = 9998;
    if (regs.regMode && regs.regMode === "pid") {
      props.regMode = 1;
      props.ti = regs.ti ? parseInt(regs.ti * 100) : 0;
      props.ti = props.ti > max ? max : props.ti;
      props.td = regs.td ? parseInt(regs.td * 100) : 0;
      props.td = props.td > max ? max : props.td;
      props.o = regs.o ? parseInt(regs.o * 10) : 0;
    } else {
      props.regMode = 2;
      props.o = regs.o ? Math.abs(parseInt(regs.o)) : 0;
    }
    props.o = props.o > max ? max : props.o;
    props.tT = regs.tT ? regs.tT : 0;
    props.H = regs.H ? regs.H : 0;
    props.Y = regs.Y ? regs.Y : 0;
    return props;
  }

  async setRegister(regName, value) {
    const reg = this.regs[regName];
    if (!reg) throw new Error(`regs[${regName}] is undefined!`);
    const res = await this.iteration(this.driver.setRegPromise.bind(this.driver), {
      iface: this.iface,
      devAddr: this.addr,
      regName: reg.driverRegName,
      value,
    });
    reg.value = res.value;
    return `${regName}=${res.value}; `;
  }

  async setParams(params = {}) {
    let resString = "";
    for (const prop in params) {
      if (Object.prototype.hasOwnProperty.call(params, prop)) {
        resString += await this.setRegister(prop, params[prop]);
      }
    }
    return resString;
  }

  async start(regs = {}) {
    await this.stop();
    if (regs && Object.keys(regs).length > 0) {
      await this.setParams(this.parseRegs(regs));
    }
    await this.setRegister("state", 17);
    return 1;
  }

  async stop() {
    await this.setRegister("state", 1);
    return 1;
  }

  getCompactHtml(props = {}) {
    const res = this.getAll();
    res.baseUrl = (props.baseUrl || "") + this.id + "/getRegs";
    res.regs = this.getRegsForHtml();
    return pug.renderFile(__dirname + "/views/main.pug", {
      device: this,
      prefix: props.prefix || "",
      res,
    });
  }

  getRegsForHtml() {
    const regs = {};
    for (const key in this.regs) {
      if (Object.prototype.hasOwnProperty.call(this.regs, key)) {
        regs[key] = this.regs[key].getAll();
      }
    }
    return regs;
  }

  getFullHtml(props) {
    return this.getCompactHtml(props);
  }
}

module.exports = ClassManager;

if (!module.parent) {
  const w2 = require("../../conf_iface.js").w2;
  const entity = new ClassManager({ iface: w2, id: "TRP08", addr: 1 });
  console.dir(entity.getCompactHtml({ baseUrl: "/devices/trp08/" }));
}
