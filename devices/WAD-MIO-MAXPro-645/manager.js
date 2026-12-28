/**
 * Клас, що керує роботою блоку вводу-виводу WAD-MIO-MAXPro-645
 */
const path = require("path");
const pug = require("pug");
const ClassDevManagerGeneral = require("../classDeviceGeneral/Manager/ClassDevManagerGeneral.js");
const driver = require("./driver.js");
const log = require("../../tools/log.js");
const regs = require("./manager_registers.js");

function normalizeProps(ifaceOrProps, addr, extra) {
  if (ifaceOrProps && typeof ifaceOrProps.send === "function") {
    const props = { ...(extra || {}) };
    props.iface = ifaceOrProps;
    props.addr = addr;
    if (props.id == null) {
      props.id = addr;
    }
    return props;
  }
  return { ...(ifaceOrProps || {}) };
}

class MaxPRO_645 extends ClassDevManagerGeneral {
  /**
   * @param {Object|*} ifaceOrProps - `{iface, addr, id}` або об'єкт інтерфейсу RS485
   * @param {Integer} [addr] - адреса приладу, якщо перший аргумент — інтерфейс
   * @param {Object} [extra] - додаткові налаштування для старого виклику `(iface, addr)`
   */
  constructor(ifaceOrProps = {}, addr = null, extra = null) {
    const props = normalizeProps(ifaceOrProps, addr, extra);
    props.driver = driver;
    props.ln = props.ln || `MaxPro645_Manager(addr=${props.addr})::`;
    props.header = props.header || {
      ua: `MAXPro-645 [${props.addr}]`,
      en: `MAXPro-645 [${props.addr}]`,
      ru: `MAXPro-645 [${props.addr}]`,
    };
    props.comment = props.comment || {
      ua: `Модуль вводу-виводу MAXPro-645`,
      en: `MAXPro-645 I/O module`,
      ru: `Модуль ввода-вывода MAXPro-645`,
    };
    props.managerDir = __dirname;
    props.regs = regs;
    super(props);
    log("w", this.ln, ` ==> Device was created`);
  }

  getId() {
    return this.addr;
  }

  async setParams(params = {}) {
    return this.setRegs(params);
  }

  async getAI() {
    return this.getRegister("AI");
  }

  async setAI() {
    throw new Error(this.ln + "setAI():: AI is only for reading");
  }

  async getAO() {
    return this.getRegister("AO");
  }

  /**
   * @param {Number} val - значення 0..100%
   * @returns {Promise<Number>}
   */
  async setAO(val = null) {
    const ln = this.ln + "setAO(" + val + ")::";
    if (val === null) {
      throw new Error(ln + "Error: value = null");
    }
    val = parseInt(val);
    if (val < 0) {
      log("e", ln, "Value must be greater than 0, received val=", val);
      val = 0;
    }
    if (val > 100) {
      log("e", ln, "Value must be less than 100, received val=", val);
      val = 100;
    }
    await this.setRegister("AO", val);
    this.regs.AO.value = val;
    return val;
  }

  async getDI() {
    const value = await this.getRegister("DI");
    return value ? 1 : 0;
  }

  async setDI() {
    throw new Error(this.ln + "setDI():: DI is only for reading");
  }

  async getDO() {
    const value = await this.getRegister("DO");
    return value ? 1 : 0;
  }

  renderHtml(fullComponent, req = {}) {
    const root = req && req.baseUrl ? String(req.baseUrl).replace(/\/?$/, "/") : "";
    return pug.renderFile(path.join(__dirname, "views", "container.pug"), {
      id: this.id,
      prefix: req && req.prefix ? req.prefix : "",
      baseUrl: root ? root + this.id : "",
      headers: { fullComponent: fullComponent === true },
    });
  }

  getCompactHtml(req) {
    return this.renderHtml(false, req);
  }

  getFullHtml(req) {
    return this.renderHtml(true, req);
  }

  async setDO(value = null) {
    if (value === null) {
      throw new Error(this.ln + "setDO():: Function must have value!");
    }
    value = value ? 1 : 0;
    await this.setRegister("DO", value);
    this.regs.DO.value = value;
    return value;
  }
}

module.exports = MaxPRO_645;

if (!module.parent) {
  const w2 = require("../../conf_iface.js").w2;
  const entity = new MaxPRO_645({ iface: w2, addr: 71, id: "flowN2" });
  console.dir(entity.getAll(), { depth: 2 });
}
