/** Модуль експортує батьківський клас що містить загальні властивості + методи для всіх менеджерів приладів */

const log = require("../../../tools/log.js");
const { dummyPromise } = require("../../../tools/dummy.js");
let test = require("../../../config.js").test;
const ClassDeviceRegGeneral = require("./ClassDevManagerRegGeneral.js");
const ClassGeneral = require("../../../ClassGeneral.js");
const pug = require("pug");
const path = require("path");
const fs = require("fs");
const express = require("express");

const timeoutErrorsCounterMax = 5;

module.exports = class ClassDevManagerGeneral extends ClassGeneral {
  /**
   * Конструктор
   * @param {Object} props - додаткові налаштування конкретного приладу
   * @param {Object} props.iface - об'єкт інтерфейсу до якого підключено цей прилад, повинен мати функцію send()
   * @param {Integer} props.addr - адреса приладу в iface
   * @param {Object} [props.driver=undefined] - драйвер приладу
   * @param {Object|null} [props.emulatorSettings=null] - налаштування емулятора приладу
   * @param {Boolean} [props.emulation=false] - увімкнути емуляцію приладу
   * @param {Array} [props.regs] - описи регістрів для this.addRegister()
   * @param {Object} props.period.if - визначає затримки між запитами для різних ситуацій
   * @param {Integer} props.period.if.portNotOpened=5 - якщо порт не відкрито
   * @param {Integer} props.period.if.timeOut=5 - якщо прилад не відповідає
   * @param {Integer} props.period.if.error=10 - помилка
   * @param {Integer} props.period.if.deviceBusy=2 - прилад зайнятий
   */

  constructor(props = {}) {
    super(props);

    let trace = 0,
      ln = "constructor::";

    // ----------- iface -------------
    if (!props.iface || typeof props.iface.send != "function") {
      throw new Error(
        ln +
          `"iface" for the device must be defined and must has the function "send"!`,
      );
    }
    this.iface = props.iface;

    // ----------- addr -------------
    if (typeof props.addr == "undefined" || props.addr == null) {
      throw new Error(
        ln +
          `Address of the device must be defined! but: addr="${props.addr}" !`,
      );
    }
    this.addr = props.addr;
    // settings for tracing
    let addr = "" + this.addr;
    addr = addr.length > 10 ? ".." + addr.slice(-10) : addr;
    // this.ln += ``;
    ln = this.ln + ln;

    // ----------- driver -------------
    if (
      !props.driver ||
      typeof props.driver.getRegPromise != "function" ||
      typeof props.driver.setRegPromise != "function"
    ) {
      throw new Error(
        ln +
          `"driver" must be defined and must have functions "getRegPromise" and "setRegPromise"!`,
      );
    }
    this.driver = props.driver;

    // опис регістрів приладу кожний регістр - сутність типу ClassDevManagerRegGeneral
    this.regs = {};

    // ----------- періоди затримки -------------
    this.period = {};
    // якщо режим тестування, зменшуємо тайминги в 2 рази = 1/2=0,5
    let k = test ? 0.5 : 1;
    let p = {};
    if (props.period && props.period.if) {
      p = props.period.if;
    }

    this.period.if = {
      //seconds
      portNotOpened: k * (p.portNotOpened ? p.portNotOpened : 5),
      timeOut: p.timeOut ? p.timeOut : 2,
      error: k * (p.error ? p.error : 10),
      deviceBusy: k * (p.deviceBusy ? p.deviceBusy : 2),
    };
    // поточне значення
    this.period.value = this.period.if.portNotOpened;

    /** лічильник помилок timeout */
    this.timeoutErrorsCounter = 0;

    /** ознака відсутності звязку з приладом */
    this.offLine = false;
    this.OffLine = false;

    // налаштування емулятора: homeDir, period, furnace, maxT
    props.emulatorSettings =
      props.emulatorSettings === undefined ? null : props.emulatorSettings;
    this.emulatorSettings = props.emulatorSettings;
    this.emulatorProps = props.emulatorSettings || {};
    this.furnace =
      this.emulatorProps.furnace == null ? null : this.emulatorProps.furnace;
    props.emulation = props.emulation === true;
    this.emulation = props.emulation;
    this.emulate = this.emulation;
    this.managerDir = props.managerDir || null;
    if (this.emulation) {
      if (!props.managerDir) {
        throw new Error(
          ln + `"managerDir" must be defined when props.emulation=true`,
        );
      }
      const Emulator = require(props.managerDir + "/emulator");
      const emulator = new Emulator({
        ...this.emulatorProps,
        addr: this.addr,
        id: this.id + "_e",
      });
      this.iface.addDevice(emulator);
      this.emulator = emulator;
    }

    if (Array.isArray(props.regs)) {
      for (const reg of props.regs) {
        this.addRegister(reg);
      }
    }
  } // constructor

  /**
   * Функція запуску приладу.
   * @param {*} regs
   */
  async start(regs = {}) {
    log("w", "start()::", "Not defined yet");
    return 1;
  }

  /**
   * Функція зупинки приладу.
   *
   * @async
   * @param {{}} [regs={}]
   * @returns {Promise}
   */
  async stop(regs = {}) {
    log("w", "stop()::", "Not defined yet");
    return 1;
  }

  /** Крок моделі печі та терморегулятора емулятора. */
  async calculate() {
    if (!this.emulator || typeof this.emulator.calculate != "function") return;
    await this.emulator.calculate();
  }

  /**
   * Додає регістр до regs
   * @param {Object | Array of Objects} reg - налаштування потрібні для створення екземпляру ClassDeviceRegGeneral
   */
  addRegister(reg) {
    if (!reg) {
      throw new Error("reg = undefined");
    }
    if (Array.isArray(reg)) {
      for (let i = 0; i < reg.length; i++) {
        this.addRegister(reg[i]);
      }
      return;
    }
    let trace = 0,
      ln = this.ln + `addRegister(${reg.id})::`;
    trace ? log("i", ln, `Started`) : null;
    if (trace) {
      log("i", ln, `reg=`);
      console.dir(reg);
    }

    if (this.regs[reg.id] != undefined) {
      throw new Error(
        ln + `Dublicate reg.id="${reg.id}"! This id already was defined!`,
      );
    }

    if (!this.driver.has(reg.id)) {
      if (!this.driver.has(reg.driverRegName)) {
        throw new Error(
          ln + `reg.id="${reg.id}" not defined in the device driver`,
        );
      }
    }

    let newReg = new ClassDeviceRegGeneral(reg);
    this.regs[newReg.id] = newReg;
    if (trace) {
      log("i", ln, `Was added the newReg=`);
      console.dir(newReg);
    }
  }

  /**
   * Перетворює список регістрів в масив та перевіряє наявність таких регістрів в менеджері
   * @param {Array | String } regsList - масив з id регістрів або рядок з сепаратором ";" Наприклад: ["T1","T2","WrongRegName"] or "T1;T2;WrongRegName"
   * @returns {Array} ["T1","T2"]
   */
  parseRegsList(regsList) {
    let trace = 0,
      ln = this.ln + `parseRegsList()::`;

    if (!Array.isArray(regsList)) {
      if (typeof regsList === "string") {
        regsList = regsList.split(";");
      } else {
        throw new Error(ln + `Uncompatible argument regsList=${regsList}`);
      }
    }
    if (trace) {
      log("i", ln, `regsList=`);
      console.dir(regsList);
    }
    // перевіряємо валідність назв регістрів
    let res = [];
    for (let i = 0; i < regsList.length; i++) {
      let key = regsList[i].trim();
      trace ? log("i", ln, `key=`, key) : null;
      if (key === "") {
        trace ? log("i", ln, `Passed`) : null;
        continue;
      }
      if (this.regs[key]) {
        res.push(key);
        trace ? log("i", ln, `Pushed`) : null;
      } else {
        console.error(ln + `regName=${key} not defined!`);
      }
    }
    trace ? log("i", ln, `res=`, res) : null;
    return res;
  }

  /**
   * Повертає список поточного стану регістрів для браузера в скороченій формі
   * @param {Array | String} regsList - список id регістрів, масив або рядок з сепаратором ";"
   * @returns {Object} - {regName:this.regs[regName].value,..} наприклад {offLine:true,T:50,H:10,..}
   */
  async getRegsValues(regsList = undefined) {
    let res = {};
    let keys = [];
    // якщо не вказано перелік регістрів - повертаємо всі
    if (regsList == undefined) {
      for (const key in this.regs) {
        if (Object.hasOwnProperty.call(this.regs, key)) {
          keys.push(key);
        }
      }
    } else {
      keys = this.parseRegsList(regsList);
    }

    for (const key of keys) {
      res[key] = await this.getReg(key);
    }
    res.offLine = this.offLine;
    return res;
  }

  /**
   * Перевіряє значення, пише регістри в прилад і повертає відповідь як getRegsValues.
   * @param {Object} regs - { regName: value, ... }
   * @returns {Promise<Object>} { regName: value, ..., offLine }
   */
  async setRegs(regs = {}) {
    const ln = this.ln + "setRegs()::";
    if (!regs || typeof regs !== "object" || Array.isArray(regs)) {
      throw new Error(ln + "regs must be an object { regName: value }");
    }

    const entries = [];
    for (const regName in regs) {
      if (!Object.prototype.hasOwnProperty.call(regs, regName)) continue;
      const reg = this.regs[regName];
      const value = regs[regName];
      if (!reg) {
        throw new Error(ln + `regs[${regName}] is undefined!`);
      }
      if (reg.readonly) {
        throw new Error(ln + `Register "${regName}" is readonly!`);
      }
      if (value === undefined || value === null) {
        throw new Error(ln + `Value of "${regName}" must be defined!`);
      }
      if (reg.min != undefined && value < reg.min) {
        throw new Error(
          ln + `val=${value} must be greater than ${regName}.min=${reg.min}!`,
        );
      }
      if (reg.max != undefined && value > reg.max) {
        throw new Error(
          ln + `val=${value} must be lower than ${regName}.max=${reg.max}!`,
        );
      }
      entries.push([regName, value, reg]);
    }

    const res = {};
    for (const [regName, value, reg] of entries) {
      const writtenRes = await this.setRegDirectly(regName, value);
      if (writtenRes == null) {
        res[regName] = null;
        continue;
      }
      const written = Array.isArray(writtenRes) ? writtenRes[0] : writtenRes;
      if (written && written.value !== undefined) {
        reg.value = written.value;
      } else {
        reg.value = value;
      }
      res[regName] = reg.value;
    }
    res.offLine = this.offLine;
    return res;
  }

  /**
   * Очікує поки порт не відкриється
   */
  async testPortOpened() {
    let trace = 0,
      ln = this.ln + "testPortOpened()::";
    let errors = 10;
    while (!this.iface.isOpened) {
      errors = errors <= 0 ? 0 : errors - 1;
      let period = this.period.if.portNotOpened * (errors == 0 ? 2 : 1);
      trace
        ? log(
            "i",
            ln,
            `Port not opened! errors=${errors}, waiting ${period} sek`,
          )
        : null;
      await dummyPromise(period * 1000);
    }
    trace ? log("i", ln, `Port opened!`) : null;
    return 1;
  }

  /** Повертає повний опис регістру */
  getRegForHtml(regName) {
    let trace = 1,
      ln = this.ln + `getRegForHtml${regName}::`;
    let reg = this.regs[regName];
    if (!regName || !reg) {
      throw new Error(ln + "regName not finded!");
    }
    return reg.getAll();
  }

  /**
   * Виконує запит по фізичному інтерфейсу, якщо інтерфейс ще не відкритий
   * - очікує його відкриття, посилає запит → встановлює прапорець this.busy →
   * після  відповіді/помилки → скидає прапорець this.busy → якщо timeout
   * → встановлює прапорець this.offLine
   * @param {async function} funcItem - функція яку потрібно виконати
   * @param {*} params - параметри що передаються до функції funcItem(params)
   * @returns
   */

  async iteration(funcItem, params) {
    let trace = 0,
      ln =
        this.ln +
        `iteration(${funcItem.name},${params.regName}${
          params.value || params.value === 0 ? "=" + params.value : ""
        })::`;
    trace
      ? log(
          "i",
          ln,
          `Started: this.busy=${this.busy}; this.offLine=${this.offLine} this.timeoutErrorsCounter=${this.timeoutErrorsCounter}`,
        )
      : null;

    if (!this.iface.isOpened) {
      trace ? log("i", ln, `Port not opened! Return null.`) : null;
      return null;
    }

    // очікуємо, якщо наразі виконується поточний запит
    // тобто закінчення попередньої операції
    let i = 0,
      period = this.period.if.deviceBusy; // лічильник повторів, період між запитами
    while (this.busy) {
      trace
        ? log(
            "",
            ln,
            `Device ${this.header.ua} are busy.Trying N:${i}. Waiting: ${period}s`,
          )
        : null;

      i++;
      await dummyPromise(period * 1000);
    }
    trace ? log("", ln, `Device not busy. Start transaction.`) : null;

    // встановлюємо ознаку транзакції
    this.busy = true;

    let res;
    // ознака успішності операції
    let ok = false;
    try {
      do {
        if (!this.iface.isOpened) {
          return null;
        }
        try {
          res = await funcItem(params);
          ok = true;
          this.timeoutErrorsCounter = 0;
          this.offLine = false;
          this.OffLine = false;
          trace ? log("i", ln, `res=`, res) : null;
        } catch (error) {
          const errText =
            (error && error.messages && error.messages.ua) ||
            (error && error.message) ||
            error;
          log("e", ln, `error=`, errText);

          if (this.isModbusError(error)) {
            throw error;
          }

          this.timeoutErrorsCounter += 1;
          if (this.timeoutErrorsCounter > timeoutErrorsCounterMax) {
            this.offLine = true;
            this.OffLine = true;
            log("e", ln + "Device offline!");
            await dummyPromise(this.period.if.timeOut * 1000);
          } else {
            await dummyPromise(this.period.if.timeOut * 1000);
          }
        }
      } while (!ok);
    } finally {
      this.busy = false;
    }

    return res;
  } //async iteration

  /**
   * Валідна помилка Modbus: прилад відповів кодом винятку.
   * @param {Error} error
   * @returns {boolean}
   */
  isModbusError(error) {
    const code = error && error.code;
    return Number.isInteger(code) && code >= 1 && code <= 11;
  }

  /**
   * false — помилка не обрив лінії: лічильник і offLine не змінюються, повтору немає.
   * @param {Error} error
   * @param {Object} params
   * @returns {boolean}
   */
  countsLinkError(error, params) {
    return !this.isModbusError(error);
  }

  /**
   * Читає регістр з приладу через iteration, без кешу.
   * @param {String} regName
   * @returns {Promise<*>} результат iteration
   */
  async getRegDirectly(regName) {
    const reg = this.regs[regName];
    if (!reg) {
      throw new Error(
        this.ln + `getRegDirectly: regs[${regName}] is undefined!`,
      );
    }
    return this.iteration(this.driver.getRegPromise.bind(this.driver), {
      iface: this.iface,
      devAddr: this.addr,
      regName: reg.driverRegName,
    });
  }

  /**
   * Пише регістр у прилад через iteration, без кешу.
   * @param {String} regName
   * @param {*} value
   * @returns {Promise<*>} результат iteration
   */
  async setRegDirectly(regName, value) {
    const reg = this.regs[regName];
    if (!reg) {
      throw new Error(
        this.ln + `setRegDirectly: regs[${regName}] is undefined!`,
      );
    }
    return this.iteration(this.driver.setRegPromise.bind(this.driver), {
      iface: this.iface,
      devAddr: this.addr,
      regName: reg.driverRegName,
      value,
    });
  }

  /** Функція записує 1 регістр в фізичний прилад
   * @param {String} regName - назва регістру, така як визначена в this.driver
   * @param {Number} value - значення регістру
   */
  async setRegister(regName, value) {
    let trace = 0,
      ln = this.ln + `setRegister(${regName}=${value})::`;
    trace ? log("i", ln, `Started`) : null;
    let reg = this.regs[regName];
    if (!reg) {
      throw new Error(ln + "regs[regName] is undefined!");
    }
    const res = await this.setRegDirectly(regName, value);
    trace ? log("i", ln, `res=`, res) : null;
    if (res == null) {
      return null;
    }
    const written = Array.isArray(res) ? res[0] : res;
    if (written && written.value !== undefined) {
      reg.value = written.value;
    } else {
      reg.value = value;
    }
    return reg.value;
  } //async setRegister(regName, value)

  async getParams(params) {
    return this.getRegsValues(params);
  }

  /** Функція повертає значення 1 регістра якщо ще не застарів - то поточне значення з regs, інакше з приладу
   * @param {String} regName - назва регістру, така як визначена в this.driver
   * @return {Number} value - значення регістру або null, якщо актуальних даних немає
   */
  async getRegister(regName) {
    let trace = 0,
      ln = this.ln + `getRegister("${regName}")::`;
    trace ? log("i", ln, `Started`) : null;
    let reg = this.regs[regName];
    if (!reg) {
      throw new Error(ln + `regs[${regName}] is undefined!`);
    }
    if (reg.isActual()) {
      trace
        ? log("i", ln, `${regName} = ${reg.value}`, " - from memory")
        : null;
      return reg.value;
    }
    let res;
    try {
      res = await this.getRegDirectly(regName);
    } catch (error) {
      log("e", ln, error && error.message ? error.message : error);
      throw error;
    }
    trace ? log("i", ln, `res=`, res) : null;
    if (res == null) {
      return null;
    }
    const item = Array.isArray(res) ? res[0] : res;
    if (item && item.value != undefined) {
      reg.value = item.value;
      if (item.detail && item.detail.afterGet) {
        reg.note = item.detail.afterGet.note;
      }
    }

    return reg.value;
  } //async getRegister(regName)

  /**
   * Повертає Express-роутер, прив'язаний до конкретного приладу.
   * Роутер береться з `managerDir/routes` цього типу приладу.
   * @param {ClassDevManagerGeneral} device
   * @returns {express.Router}
   */
  static router(device) {
    if (!device) {
      throw new Error("ClassDevManagerGeneral.router: device must be defined");
    }
    if (device._httpRouter) {
      return device._httpRouter;
    }

    let boundRouter = null;
    if (typeof device.constructor.createRouter === "function") {
      boundRouter = device.constructor.createRouter(device);
    } else if (device.managerDir) {
      const routesFile = path.join(device.managerDir, "routes", "index.js");
      if (fs.existsSync(routesFile)) {
        const createRouter = require(routesFile);
        if (typeof createRouter === "function") {
          boundRouter = createRouter(device);
        }
      }
    }

    device._httpRouter = boundRouter || express.Router();
    return device._httpRouter;
  }

  /**
   * Обробляє HTTP-запит цього приладу.
   * @returns результат ClassDevManagerGeneral.router(this)
   */
  router(req, res, next) {
    return ClassDevManagerGeneral.router(this)(req, res, next);
  }

  /**
   * Повертає html з компактним поданням пристрою
   * @param {Oblject} req - об'єкт запиту html
   * @returns
   */
  getCompactHtml(req) {
    return pug.render(`p ${this.ln}getCompactHtml(): Not defined yet`);
  }

  /**
   * Повертає html з розширеним поданням пристрою
   * @param {Oblject} req - об'єкт запиту html
   * @returns
   */
  getFullHtml(req) {
    return pug.render(`p ${this.ln}getFullHtml(): Not defined yet`);
  }
}; // class

module.exports.prototype.getReg = module.exports.prototype.getRegister;
module.exports.prototype.setReg = module.exports.prototype.setRegister;
