const ClassDriverGeneral = require("../classDeviceGeneral/Driver/ClassDriverGeneral");
const { degC } = require("../../config.js").units;

const minutes = { ua: `хв`, en: `min`, ru: `мин` };

function fromBCD(buf) {
  const str = Buffer.from(buf).toString("hex");
  return str[0] * 1000 + str[1] * 100 + str[2] * 10 + str[3] * 1;
}

function toBCD(val) {
  const line = ("0000" + String(val)).slice(-4);
  const n = parseInt(line, 16);
  return Number.isNaN(n) ? null : n;
}

function fromClock(buf) {
  const val = fromBCD(buf);
  const hrs = parseInt(val / 100);
  const mins = val - hrs * 100;
  return hrs * 60 + mins;
}

function toClock(val) {
  const hrs = parseInt(val / 60);
  const mins = val - hrs * 60;
  return toBCD(hrs * 100 + mins);
}

function readOnly(env) {
  throw new Error(`Register "${env.id}" is readonly !`);
}

function getFC3(env) {
  return {
    data: { FC: 3, addr: env.addr, data: 1 },
    err: null,
  };
}

function setFC6(env, data) {
  return {
    data: { FC: 6, addr: env.addr, data },
    err: null,
  };
}

function bcdValue(buf, title) {
  if (!Buffer.isBuffer(buf) || buf.length < 2) {
    return {
      err: `Не можу перетворити буфер у число: ${title}`,
      data: { value: null, note: title },
    };
  }
  return { err: null, data: { value: fromBCD(buf), note: title } };
}

function clockValue(buf, title) {
  if (!Buffer.isBuffer(buf) || buf.length < 2) {
    return {
      err: `Не можу перетворити буфер у хвилини: ${title}`,
      data: { value: null, note: title },
    };
  }
  return { err: null, data: { value: fromClock(buf), note: title } };
}

const driver = new ClassDriverGeneral({
  id: "trp08_driver",
  header: { ua: `ТРП-08`, en: `TRP-08`, ru: `ТРП-08` },
  comment: {
    ua: `Терморегулятор ТРП-08`,
    en: `TRP-08 thermoregulator`,
    ru: `Терморегулятор ТРП-08`,
  },
  timeout: 2000,
});

driver.addRegister({
  id: "state",
  addr: 0x0000,
  header: { ua: `Стан приладу`, en: `State of device`, ru: `Состояние прибора` },
  units: { ua: ``, en: ``, ru: `` },
  _get() {
    return getFC3(this);
  },
  get_(buf) {
    const data = buf[1];
    const notes = {
      7: `Стоп`,
      23: `Пуск`,
      71: `Аварія в режимі Стоп`,
      87: `Аварія в режимі Пуск`,
    };
    if (notes[data] == undefined) {
      return {
        err: `Невідомий код стану: ${data}`,
        data: { value: null, note: `Невідомий код стану: ${data}` },
      };
    }
    return { err: null, data: { value: data, note: notes[data] } };
  },
  _set(data) {
    if (data != 1 && data != 17) {
      return {
        err: `Недопустимий параметр запису: ${data} (можна 17-Пуск; 1-Стоп)`,
        data: null,
      };
    }
    return setFC6(this, data);
  },
  set_(buf) {
    return { err: null, data: { value: buf.readUInt16BE(0), note: `` } };
  },
});

driver.addRegister({
  id: "T",
  addr: 0x0001,
  header: {
    ua: `Поточна температура`,
    en: `Current temperature`,
    ru: `Текущая температура`,
  },
  units: degC,
  _get() {
    return getFC3(this);
  },
  get_(buf) {
    return bcdValue(buf, `Поточна температура`);
  },
  _set() {
    readOnly(this);
  },
  set_() {
    readOnly(this);
  },
});

driver.addRegister({
  id: "timer",
  addr: 0x0002,
  header: {
    ua: `Час від початку кроку`,
    en: `Step timer`,
    ru: `Время от начала шага`,
  },
  units: minutes,
  _get() {
    return getFC3(this);
  },
  get_(buf) {
    return clockValue(buf, `Час від початку кроку`);
  },
  _set() {
    readOnly(this);
  },
  set_() {
    readOnly(this);
  },
});

driver.addRegister({
  id: "regMode",
  addr: 0x0003,
  header: {
    ua: `Закон регулювання`,
    en: `Control law`,
    ru: `Закон регулирования`,
  },
  units: { ua: ``, en: ``, ru: `` },
  _get() {
    return getFC3(this);
  },
  get_(buf) {
    const data = buf[1];
    const notes = {
      0: `Регулювання вимкнено`,
      1: `ПІД-закон`,
      2: `Позиційний прямий закон`,
      3: `Позиційний зворотній закон`,
    };
    if (notes[data] == undefined) {
      return {
        err: `Невідомий код regMode: ${data}`,
        data: { value: null, note: `Невідомий код regMode: ${data}` },
      };
    }
    return { err: null, data: { value: data, note: notes[data] } };
  },
  _set(data) {
    if (data < 0 || data > 3) {
      return {
        err: `regMode має бути 0..3, отримано ${data}`,
        data: null,
      };
    }
    return setFC6(this, data);
  },
  set_(buf) {
    return this.get_(buf);
  },
});

function addBcdRegister(id, addr, header, units) {
  driver.addRegister({
    id,
    addr,
    header,
    units,
    _get() {
      return getFC3(this);
    },
    get_(buf) {
      return bcdValue(buf, header.ua);
    },
    _set(data) {
      const val = toBCD(data);
      if (val === null) {
        return { err: `Не можу перетворити в BCD: ${data}`, data: null };
      }
      return setFC6(this, val);
    },
    set_(buf) {
      return this.get_(buf);
    },
  });
}

function addClockRegister(id, addr, header) {
  driver.addRegister({
    id,
    addr,
    header,
    units: minutes,
    _get() {
      return getFC3(this);
    },
    get_(buf) {
      return clockValue(buf, header.ua);
    },
    _set(data) {
      const val = toClock(data);
      if (val === null) {
        return { err: `Не можу перетворити в час: ${data}`, data: null };
      }
      return setFC6(this, val);
    },
    set_(buf) {
      return this.get_(buf);
    },
  });
}

addBcdRegister(
  "tT",
  0x0100,
  { ua: `Цільова температура`, en: `Goal temperature`, ru: `Целевая температура` },
  degC,
);
addClockRegister("H", 0x0120, {
  ua: `Час розігрівання`,
  en: `Heating time`,
  ru: `Время разогрева`,
});
addClockRegister("Y", 0x0140, {
  ua: `Час витримки`,
  en: `Holding time`,
  ru: `Время выдержки`,
});
addBcdRegister(
  "o",
  0x0160,
  {
    ua: `Підсилення ПІД або гістерезис`,
    en: `PID gain or hysteresis`,
    ru: `Усиление ПИД или гистерезис`,
  },
  { ua: ``, en: ``, ru: `` },
);
addBcdRegister(
  "ti",
  0x0180,
  { ua: `Час інтегрування`, en: `Integration time`, ru: `Время интегрирования` },
  { ua: ``, en: ``, ru: `` },
);
addBcdRegister(
  "td",
  0x01a0,
  {
    ua: `Час диференціювання`,
    en: `Derivative time`,
    ru: `Время дифференцирования`,
  },
  { ua: ``, en: ``, ru: `` },
);
addBcdRegister(
  "u",
  0x01c0,
  { ua: `Зміщення ПІД`, en: `PID offset`, ru: `Смещение ПИД` },
  { ua: ``, en: ``, ru: `` },
);

module.exports = driver;
