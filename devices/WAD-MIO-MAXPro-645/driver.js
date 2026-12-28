const ClassDriverGeneral = require("../classDeviceGeneral/Driver/ClassDriverGeneral");
const { percent } = require("../../config.js").units;
const log = require("../../tools/log.js");
const gLn = "WAD-MIO-MAXPro-645_driver::";
/** 1 — трасування формування запиту і розбору відповіді кожного регістра */
let gTrace = 0;

const emptyUnits = { ua: ``, en: ``, ru: `` };

/**
 * Throws an error indicating that the specified register is read-only.
 *
 * @param {Object} env - The environment object containing register details (env=this).
 * @param {string} env.id - The identifier of the register.
 * @return {{err:Error,data:null}}
 */
let readOnly = function (env) {
  let err = new Error(`Register "${env.id}" is readonly !`);
  return { err, data: null };
};

/** Запит FC3 на вказану кількість регістрів */
const _getFC3 = function (env, count = 1) {
  return {
    data: {
      FC: 3,
      addr: env.addr,
      data: count,
    },
    err: null,
  };
};

/** Перетворює uint16 [0..65535] у відсотки 0..100 */
function rawToPercent(raw) {
  return (100 / 0xffff) * raw;
}

/** Перетворює відсотки 0..100 у uint16 [0..65535] */
function percentToRaw(value) {
  return parseInt((0xffff * value) / 100);
}

function requireBuffer(buf, minLen, ln) {
  if (!Buffer.isBuffer(buf) || buf.length < minLen) {
    return new Error(
      ln +
        `Invalid buffer length=${buf && buf.length}, expected at least ${minLen}`,
    );
  }
  return null;
}

// ---------- driver creation ------------

let driver = new ClassDriverGeneral({
  id: "WAD-MIO-MAXPro-645_driver",
  header: {
    ua: `WAD-MIO-MAXPro-645_driver`,
    en: `WAD-MIO-MAXPro-645_driver`,
    ru: `WAD-MIO-MAXPro-645_driver`,
  },
  comment: {
    ua: `Модуль вводу-виводу MAXPro-645`,
    en: `MAXPro-645 I/O module`,
    ru: `Модуль ввода-вывода MAXPro-645`,
  },
  timeout: 1000,
});

// ------------ SN ---------
// Системна карта: доступ лише до двох регістрів, адреса парна. SN — uint32 з 0x0002.
driver.addRegister({
  id: "SN",
  addr: 0x0002,
  header: {
    ua: `Серійний номер`,
    en: `Serial number`,
    ru: `Серийный номер`,
  },
  note: `Serial number`,
  units: emptyUnits,
  _get: function () {
    let trace = gTrace,
      ln = this.id + `::_get()::`;
    let req = _getFC3(this, 2);
    if (trace) {
      console.log(ln + `req=`);
      console.dir(req, { depth: 1 });
    }
    return req;
  },
  get_: function (arg) {
    let trace = gTrace,
      ln = gLn + this.id + `::get_::`;
    let err = requireBuffer(arg, 4, ln);
    if (err) {
      return { err, data: null };
    }
    let value = arg.readUInt32BE(0);
    let res = { err: null, data: { value, note: this.note } };
    if (trace) {
      log("i", ln, `value=${value}`);
    }
    return res;
  },
  _set: function () {
    return readOnly(this);
  },
  set_: function () {
    return readOnly(this);
  },
}); // addRegister(SN)

// ------------ AI ---------
// Карта результатів цього виробу: AI ui16 = 0x400B
driver.addRegister({
  id: "AI",
  addr: 0x400b,
  header: {
    ua: `Аналоговий вхід`,
    en: `Analog input`,
    ru: `Аналоговый вход`,
  },
  note: `Analog input`,
  units: percent,
  _get: function () {
    let trace = gTrace,
      ln = this.id + `::_get()::`;
    let req = _getFC3(this, 1);
    if (trace) {
      console.log(ln + `req=`);
      console.dir(req, { depth: 1 });
    }
    return req;
  },
  get_: function (arg) {
    let trace = gTrace,
      ln = gLn + this.id + `::get_::`;
    let err = requireBuffer(arg, 2, ln);
    if (err) {
      return { err, data: null };
    }
    let value = rawToPercent(arg.readUInt16BE(0));
    let res = { err: null, data: { value, note: this.note } };
    if (trace) {
      log("i", ln, `value=${value}`);
    }
    return res;
  },
  _set: function () {
    return readOnly(this);
  },
  set_: function () {
    return readOnly(this);
  },
}); // addRegister(AI)

// ------------ DI ---------
// Карта результатів цього виробу: DIO 1 = 0x4012. 0 — погашено, 1 — увімкнено.
driver.addRegister({
  id: "DI",
  addr: 0x4012,
  header: {
    ua: `Дискретний вхід`,
    en: `Digital input`,
    ru: `Дискретный вход`,
  },
  note: `Digital input`,
  units: emptyUnits,
  _get: function () {
    let trace = gTrace,
      ln = this.id + `::_get()::`;
    let req = _getFC3(this, 1);
    if (trace) {
      console.log(ln + `req=`);
      console.dir(req, { depth: 1 });
    }
    return req;
  },
  get_: function (arg) {
    let trace = gTrace,
      ln = gLn + this.id + `::get_::`;
    let err = requireBuffer(arg, 2, ln);
    if (err) {
      return { err, data: null };
    }
    let raw = arg.readUInt16BE(0);
    let value = raw ? 1 : 0;
    let res = { err: null, data: { value, note: this.note } };
    if (trace) {
      log("i", ln, `raw=${raw}; value=${value}`);
    }
    return res;
  },
  _set: function () {
    return readOnly(this);
  },
  set_: function () {
    return readOnly(this);
  },
}); // addRegister(DI)

// ------------ AO ---------
// Карта результатів цього виробу: AO ui16 = 0x400F
driver.addRegister({
  id: "AO",
  addr: 0x400f,
  header: {
    ua: `Аналоговий вихід`,
    en: `Analog output`,
    ru: `Аналоговый выход`,
  },
  note: `Analog output`,
  units: percent,
  _get: function () {
    let trace = gTrace,
      ln = this.id + `::_get()::`;
    let req = _getFC3(this, 1);
    if (trace) {
      console.log(ln + `req=`);
      console.dir(req, { depth: 1 });
    }
    return req;
  },
  get_: function (arg) {
    let trace = gTrace,
      ln = gLn + this.id + `::get_::`;
    let err = requireBuffer(arg, 2, ln);
    if (err) {
      return { err, data: null };
    }
    let value = rawToPercent(arg.readUInt16BE(0));
    let res = { err: null, data: { value, note: this.note } };
    if (trace) {
      log("i", ln, `value=${value}`);
    }
    return res;
  },
  _set: function (arg) {
    let trace = gTrace,
      ln = this.id + `::_set(${arg})::`;
    let value = Number(arg);
    if (!Number.isFinite(value) || value < 0 || value > 100) {
      let err = new RangeError(
        ln + `Invalid value=${arg} for AO register! Should be 0..100`,
      );
      return { err, data: null };
    }
    let data = {
      addr: this.addr,
      FC: 6,
      data: percentToRaw(value),
    };
    if (trace) {
      console.log(ln + `data=`);
      console.dir(data, { depth: 1 });
    }
    return { err: null, data };
  },
  set_: function (arg) {
    let ln = gLn + this.id + `::set_::`;
    let err = requireBuffer(arg, 2, ln);
    if (err) {
      return { err, data: null };
    }
    let value = rawToPercent(arg.readUInt16BE(0));
    return { err: null, data: { value, note: this.note } };
  },
}); // addRegister(AO)

// ------------ DO ---------
// Карта результатів цього виробу: DIO 3 = 0x4014
driver.addRegister({
  id: "DO",
  addr: 0x4014,
  header: {
    ua: `Дискретний вихід`,
    en: `Digital output`,
    ru: `Дискретный выход`,
  },
  note: `Digital output`,
  units: emptyUnits,
  _get: function () {
    let trace = gTrace,
      ln = this.id + `::_get()::`;
    let req = _getFC3(this, 1);
    if (trace) {
      console.log(ln + `req=`);
      console.dir(req, { depth: 1 });
    }
    return req;
  },
  get_: function (arg) {
    let trace = gTrace,
      ln = gLn + this.id + `::get_::`;
    let err = requireBuffer(arg, 2, ln);
    if (err) {
      return { err, data: null };
    }
    let value = arg.readUInt16BE(0) ? 1 : 0;
    let res = { err: null, data: { value, note: this.note } };
    if (trace) {
      log("i", ln, `value=${value}`);
    }
    return res;
  },
  _set: function (arg) {
    let trace = gTrace,
      ln = this.id + `::_set(${arg})::`;
    if (arg != 0 && arg != 1) {
      let err = new RangeError(
        ln + `Invalid value=${arg} for DO register! Should be 0 or 1`,
      );
      return { err, data: null };
    }
    let data = {
      addr: this.addr,
      FC: 6,
      data: arg ? 1 : 0,
    };
    if (trace) {
      console.log(ln + `data=`);
      console.dir(data, { depth: 1 });
    }
    return { err: null, data };
  },
  set_: function (arg) {
    let ln = gLn + this.id + `::set_::`;
    let err = requireBuffer(arg, 2, ln);
    if (err) {
      return { err, data: null };
    }
    let value = arg.readUInt16BE(0) ? 1 : 0;
    return { err: null, data: { value, note: this.note } };
  },
}); // addRegister(DO)

// Старий менеджер викликає getRegPromise/setRegPromise без прив'язки this
// і передає адресу приладу в полі id.
function withDevAddr(props) {
  if (!props) return props;
  if (props.devAddr == null && props.id != null) {
    return { ...props, devAddr: props.id };
  }
  return props;
}

function attachTimestamp(data) {
  let ts = (data && data.timestamp) || new Date();
  if (Array.isArray(data)) {
    data.timestamp = ts;
    for (let i = 0; i < data.length; i++) {
      if (data[i] && data[i].timestamp == null) {
        data[i].timestamp = ts;
      }
    }
  } else if (data && data.timestamp == null) {
    data.timestamp = ts;
  }
  return data;
}

let getRegPromise = driver.getRegPromise.bind(driver);
let setRegPromise = driver.setRegPromise.bind(driver);
driver.getReg = driver.getReg.bind(driver);
driver.setReg = driver.setReg.bind(driver);
driver.has = driver.has.bind(driver);
driver.getRegPromise = function (props) {
  return getRegPromise(withDevAddr(props)).then(attachTimestamp);
};
driver.setRegPromise = function (props) {
  return setRegPromise(withDevAddr(props)).then(attachTimestamp);
};

module.exports = driver;

if (!module.parent) {
  driver.printRegsDescription();
}
