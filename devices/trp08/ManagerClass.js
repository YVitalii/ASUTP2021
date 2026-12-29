const path = require("path");
const ClassDevManagerGeneral = require("../classDeviceGeneral/Manager/ClassDevManagerGeneral.js");
const driver = require("./driver.js");
const log = require("../../tools/log.js");
const pug = require("pug");
const regs = require("./trp08_manager_registers.js");

class ClassManager extends ClassDevManagerGeneral {
  /**
   * @param {Object} props
   * @param {Object} props.iface - інтерфейс приладу
   * @param {Number} props.addr - адреса приладу в мережі
   * @param {String} props.id - ідентифікатор приладу
   * @param {Number} [props.addT=0]
   * @param {Boolean} [props.emulation=false]
   * @param {Object|null} [props.emulatorSettings] - налаштування емулятора
   * @param {String} [props.emulatorSettings.homeDir]
   * @param {Number} [props.emulatorSettings.period]
   * @param {Object|null} [props.emulatorSettings.furnace] - null або налаштування конструктора моделі печі
   * @param {Number} [props.emulatorSettings.maxT]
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
    props.emulation = props.emulation === true || props.emulate === true;
    const emulatorSettings = props.emulatorSettings || props.emulator || null;
    props.emulatorSettings = emulatorSettings
      ? {
          homeDir: emulatorSettings.homeDir,
          period: emulatorSettings.period,
          furnace:
            emulatorSettings.furnace == null ? null : emulatorSettings.furnace,
          maxT: emulatorSettings.maxT,
        }
      : null;
    props.regs = regs;

    super(props);
    this.addT = props.addT ? props.addT : 0;

    log("w", this.ln, ` ==> Device was created`);
  }

  getAddT() {
    return this.addT;
  }

  async getT() {
    return this.getRegister("T");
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

  async setParams(params = {}) {
    return this.setRegs(params);
  }

  async start(regs = {}) {
    await this.stop();
    if (regs && Object.keys(regs).length > 0) {
      await this.setRegs(this.parseRegs(regs));
    }
    await this.setReg("state", 17);
    return 1;
  }

  async stop() {
    await this.setReg("state", 1);
    return 1;
  }

  renderHtml(fullComponent, props = {}) {
    const root = props && props.baseUrl ? String(props.baseUrl).replace(/\/?$/, "/") : "";
    return pug.renderFile(path.join(__dirname, "vue", "container.pug"), {
      id: this.id,
      prefix: props && props.prefix ? props.prefix : "",
      baseUrl: root ? root + this.id : "",
      fullComponent: fullComponent === true,
    });
  }

  getCompactHtml(props = {}) {
    return this.renderHtml(false, props);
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
    return this.renderHtml(true, props);
  }
}

module.exports = ClassManager;

if (!module.parent) {
  const w2 = require("../../conf_iface.js").w2;
  const entity = new ClassManager({ iface: w2, id: "TRP08", addr: 1 });
  console.dir(entity.getCompactHtml({ baseUrl: "/devices/trp08/" }));
}
