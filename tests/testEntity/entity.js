// cd ./tests/testEntity
// supervisor --no-restart-on exit ./entity.js

// ----------- приклад опису сутності ----------------
const classEntityFurnace = require("../../entities/general/ClassEntityFurnace.js");
// const dummy = require("../../tools/dummy.js").dummyPromise;
const log = require("../../tools/log.js");
let trace = 1,
  gLn = __filename + "::";

// ------ ідентифікатор печі,
// так як використовується в якості назви теки на диску та URL
// то не повинен містити в собі заборонені символи
let props = {
  id: "PES-3-2",
  homeDir: __dirname,
};

// -- коротке імя печі
props.shortName = {
  ua: "ПЕС-3/1000-2",
  en: "PES-3/1000-2",
  ru: "ПЕС-3/1000-2",
};

// -- повне імя печі, якщо не вказано  props.fullName = props.shortName
props.fullName = {
  ua: "Електропіч " + props.shortName.ua,
  en: "Furnace " + props.shortName.en,
  ru: "Електропечь " + props.shortName.ru,
};

// -- максимальна температура в печі required {Number}
props.maxT = 1000;
if (trace) {
  log("i", gLn, `props=`);
  console.dir(props);
}

// -------- створюємо та повертаємо об'єкт печі
let entity = new classEntityFurnace(props);

// -----------------  налаштування приладів, що входять до складу печі ------------

// ------------- інтерфейс(и)
const ifaceW2 = require("../../conf_iface.js").w2;
const { emulateDevices } = require("../../config.js");

// ----------------------------- прилади -----------------
// --- менеджери
const TRP08 = require("../../devices/trp08/manager.js");
// const TRM251 = require("../../devices/OWEN_TRM251/manager.js");

function makeTrp08(addr, id, addT) {
  return new TRP08({
    iface: ifaceW2,
    addr,
    id,
    addT,
    emulate: !!emulateDevices,
    emulator: {
      homeDir: props.homeDir,
      furnace: null,
      period: 30,
      maxT: entity.maxT,
    },
  });
}

// --------- нижня зона -------------------
let furnace1 = makeTrp08(1, "furnace1", 0);
entity.devicesManager.addDevice(furnace1.id, furnace1);
// --------- середня зона -------------------
let furnace2 = makeTrp08(2, "furnace2", 3);
entity.devicesManager.addDevice(furnace2.id, furnace2);
// --------- верхня зона -------------------
let furnace3 = makeTrp08(3, "furnace3", 6);
entity.devicesManager.addDevice(furnace3.id, furnace3);
entity.devices = entity.devicesManager;

async function getRegister(id, reg) {
  const dev = entity.devicesManager.getDevice(id);
  if (emulateDevices && reg != "tT") {
    await dev.calculate();
    if (dev.regs[reg]) dev.regs[reg].timestamp = 0;
  }
  return await dev.getRegister(reg);
}

// let furnaceUp = new TRP08({ iface: ifaceW2, addr: 1, id: "furnace", addT: 0 });

// let furnace = new TRM251({ iface: ifaceW2, addr: 1, id: "furnace", addT: 0 });

// // --- створюємо та реєструємо прилад №2 -  центр камери
// let dev2 = new TRP08({ iface: ifaceW2, addr: 2, id: "trp08n2", addT: 0 });
// entity.devicesManager.addDevice(dev2.id, dev2);

// --- створюємо та реєструємо прилад №3 -  MB110-8A
// const MB110 = require("../../devices/OWEN_MB110-8A/manager.js");
// let dev3 = new MB110({ iface: ifaceW2, addr: 16, id: "mb110", addT: 0 });
// entity.devicesManager.addDevice(dev3.id, dev3);

// --------------  налаштування менеджера термічного процесу ----------------------
let taskThermal = entity.tasksManager.getTask("taskThermal");
// додаємо прилади, що беруть участь в процесі
// console.log("dev3=", dev3.id);
// console.dir(dev3);
taskThermal.addDevice(furnace1);
taskThermal.addDevice(furnace2);
taskThermal.addDevice(furnace3);

// --------------  налаштування менеджера логування процесу ----------------------
var logger = entity.loggerManager;
let units = { ua: `°C`, en: `°C`, ru: `°C` };
// ---- додаємо регістр для логування + його опис
logger.addReg({
  id: "tT",
  units,
  header: {
    ua: `Ціль`,
    en: `Goal`,
    ru: `Цель`,
  },
  comment: {
    ua: `Цільова температура`,
    en: `Target temperature`,
    ru: `Заданная температура`,
  },
  getValue: async () => {
    // повинна повертати числове значення регістру
    return await getRegister("furnace1", "tT");
  },
}); //logger.addReg(

// ---- додаємо регістр для логування + його опис
logger.addReg({
  id: "T1",
  units,
  header: {
    ua: `T1`,
    en: `T1`,
    ru: `T1`,
  },
  comment: {
    ua: `Низ. Поточна температура.`,
    en: `Bottom. Current temperature.`,
    ru: `Низ. Текущая температура в печи`,
  },

  getValue: async () => {
    // повинна повертати числове значення регістру
    // в емуляції T1 робить крок furnace1; tT_current лише читає уставку після зон
    return await getRegister("furnace1", "T");
  },
}); //logger.addReg(id: "T1"

// ---- додаємо регістр для логування + його опис
logger.addReg({
  id: "T2",
  units,
  header: {
    ua: `T2`,
    en: `T2`,
    ru: `T2`,
  },
  comment: {
    ua: `Центр. Поточна температура.`,
    en: `Middle. Current temperature.`,
    ru: `Центр. Текущая температура в печи`,
  },
  getValue: async () => {
    // повинна повертати числове значення регістру
    return await getRegister("furnace2", "T");
  },
}); //logger.addReg(id: "T2"

// ---- додаємо регістр для логування + його опис
logger.addReg({
  id: "T3",
  units,
  header: {
    ua: `T3`,
    en: `T3`,
    ru: `T3`,
  },
  comment: {
    ua: `Верх. Поточна температура.`,
    en: `Top. Current temperature.`,
    ru: `Верх. Текущая температура в печи`,
  },

  getValue: async () => {
    // повинна повертати числове значення регістру
    return await getRegister("furnace3", "T");
  },
}); //logger.addReg(id: "T3"

// Поточна уставка рампи є лише в емуляторі. У реальному ТРП-08 регістра tT_current немає.
// Стоїть після T1–T3: крок furnace1 уже зробив T1, тут лише читання уставки.
if (emulateDevices) {
  logger.addReg({
    id: "tT_current",
    units,
    header: {
      ua: `tT пот.`,
      en: `tT current`,
      ru: `tT тек.`,
    },
    comment: {
      ua: `Поточна уставка нагріву`,
      en: `Current heating setpoint`,
      ru: `Текущая уставка нагрева`,
    },
    getValue: async () => {
      const dev = entity.devices.getDevice("furnace1");
      const setPoint = Number(dev.setPoint);
      return Number.isFinite(setPoint) ? Math.round(setPoint * 10) / 10 : setPoint;
    },
  });
}

entity.processManager.afterAll = async function () {
  // функція, що викликається після завершення всієї програми
  let trace = 1,
    ln = entity.ln + `entity.js.processManager.afterAll()::`;
  if (trace) {
    console.log(ln + `entity.id=${entity.id}`);
    //console.dir(this, { depth: 1, colors: true });
  }
  const ids = ["furnace1", "furnace2", "furnace3"];
  for (const id of ids) {
    const dev = this.devicesManager.getDevice(id);
    if (!dev) {
      log("e", ln + `Device ${id} not found!`);
      continue;
    }
    if (trace) {
      console.log(ln + `dev=${id}`);
    }
    // ---- зупиняємо нагрівання
    // ---- ця дія дозволяє ввімкнути дзвінок через 1 хв після закінчення програми
    // ---- якщо цієї дії немає - то кінець програми на терморегуляторі ТРП не призводить
    // ---- до ввімкнення звукового сигналу
    await dev.start({ tT: 20, H: 0, Y: 1, o: 2 });
  }
  return;
  // ---- запускаємо менеджер процесів
};

module.exports = entity;

// --------- для контролю створеного об'єкту ------------
trace = 0;
if (trace) {
  console.log(gLn + `entity.processManager=`);
  console.dir(entity.processManager, { depth: 2, colors: true });
  // entity.processManager.afterAll();
}

if (!module.parent) {
}
