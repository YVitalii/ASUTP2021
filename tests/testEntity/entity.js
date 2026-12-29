// cd ./tests/testEntity
// supervisor --timestamp --no-restart-on exit ./entity.js

// ----------- приклад опису сутності ----------------
const classEntityFurnace = require("../../entities/general/ClassEntityFurnace.js");
const dummy = require("../../tools/dummy.js").dummyPromise;
const log = require("../../tools/log.js");
const ClassThermalTaskSimple = require("../../controllers/thermoController/ClassTaskThermal/ClassTaskThermalSimple.js");
// const beforeProgramSet = require("../../devices/OWEN_TRM251/TRM251_StepsMan_befProgCreated.js");
// const ClassStep_TRM251_Thermal = require("../../devices/OWEN_TRM251/ClassStep_TRM251_Thermal.js");
// const ClassStep_TRM251_goToPrSt = require("../../devices/OWEN_TRM251/ClassStep_TRM251_goToPrSt.js");
// const ClassStep_TRM251_ProgLoadToDev = require("../../devices/OWEN_TRM251/ClassStep_TRM251_ProgLoadToDev.js");
// const ClassStep_TRM251_Start = require("../../devices/OWEN_TRM251/ClassStep_TRM251_Start.js");
// const ClassStep_TRM251_Stop = require("../../devices/OWEN_TRM251/ClassStep_TRM251_Stop.js");
let trace = 0,
  gln = __filename + "::";

// ------ ідентифікатор печі,
// так як використовується в якості назви теки на диску та URL
// то не повинен містити в собі заборонені символи

let code = "-5,7.5,7.5,2/10";
let props = {
  id: "SNO" + code.replaceAll("/", ")") + "_2026-10",
  homeDir: __dirname,
};
// -- коротке імя печі
props.shortName = {
  ua: `СНО${code}`,
  en: `SNO${code}`,
  ru: `СНО${code}`,
};

// -- повне імя печі, якщо не вказано  props.fullName = props.shortName
props.fullName = {
  ua: `Електропіч ${props.shortName.ua}`,
  en: `Furnace ${props.shortName.en}`,
  ru: `Електропечь ${props.shortName.ru}`,
};

// -- максимальна температура в печі required {Number}
props.maxT = 1000;

// -------- створюємо та повертаємо об'єкт печі
let entity = new classEntityFurnace(props);

entity.tasksManager.addTaskType(
  new ClassThermalTaskSimple({ maxT: props.maxT }),
);

// -----------------  налаштування приладів, що входять до складу печі ------------

// ------------- інтерфейс(и)
const ifaceW2 = require("../../conf_iface.js").w2;

// ----------------------------- прилади -----------------
// --- менеджери
const TRP08 = require("../../devices/trp08/manager.js");
// const TRM251 = require("../../devices/OWEN_TRM251/manager.js");
const MaxPRO_645 = require("../../devices/WAD-MIO-MAXPro-645/manager.js");
// --- створюємо та реєструємо прилад №1 - той що стоїть в печі
// let furnace = new TRP08(ifaceW2, 1, { id: "furnace", addT: 0 });
// let furnace = new TRM251({ iface: ifaceW2, addr: 16, id: "furnace", addT: 0 });
// entity.devicesManager.addDevice(furnace.id, furnace);

// Кроки TRM-251 збираються з активної програми перед першим setProgram.
// entity.stepsManager.beforeProgramCreated = function ({ program }) {
//   return beforeProgramSet(program).map((item, index) => {
//     if (index === 0) return item;
//     return { ...item, device: furnace, maxT: props.maxT };
//   });
// };
// entity.stepsManager.addStepType(
//   ClassStep_TRM251_Thermal.type,
//   ClassStep_TRM251_Thermal,
//   furnace,
// );
// entity.stepsManager.addStepType(
//   ClassStep_TRM251_goToPrSt.type,
//   ClassStep_TRM251_goToPrSt,
//   furnace,
// );
// entity.stepsManager.addStepType(
//   ClassStep_TRM251_ProgLoadToDev.type,
//   ClassStep_TRM251_ProgLoadToDev,
//   furnace,
// );
// entity.stepsManager.addStepType(
//   ClassStep_TRM251_Start.type,
//   ClassStep_TRM251_Start,
//   furnace,
// );
// entity.stepsManager.addStepType(
//   ClassStep_TRM251_Stop.type,
//   ClassStep_TRM251_Stop,
//   furnace,
// );

// let tasks = require("../../devices/OWEN_TRM251/tests/program_tasksList.js");

// setTimeout(() => {
//   console.log("------------- entity.stepsManager= ---------------");
//   console.dir(entity.stepsManager.program, { depth: 2, colors: true });
// }, 5000);
// entity.stepsManager.createProgram(tasks);

// // --- створюємо та реєструємо прилад №2 -  центр камери
// let dev2 = new TRP08(ifaceW2, 2, { id: "trp08n2", addT: 0 });
// entity.devicesManager.addDevice(dev2.id, dev2);

// --- створюємо та реєструємо прилад №3 -  MB110-8A
// const MB110 = require("../../devices/OWEN_MB110-8A/manager.js");
// let dev3 = new MB110({ iface: ifaceW2, addr: 16, id: "mb110", addT: 0 });
// entity.devicesManager.addDevice(dev3.id, dev3);

for (const addr of [71, 72, 73]) {
  const dev = new MaxPRO_645({
    iface: ifaceW2,
    addr,
    id: "maxpro" + addr,
    emulation: true,
  });
  entity.devicesManager.addDevice(dev.id, dev);
}

for (const item of [
  {
    id: "furnace",
    addr: 2,
    header: { ua: "Піч", en: "Furnace", ru: "Печь" },
    comment: {
      ua: "Температура в Печі",
      en: "Temperature in Furnace",
      ru: "Температура в Печи",
    },
  },
  {
    id: "retort",
    addr: 4,
    header: { ua: "Реторта", en: "Retort", ru: "Реторта" },
    comment: {
      ua: "Температура в Реторті",
      en: "Temperature in Retort",
      ru: "Температура в Реторте",
    },
  },

  {
    id: "utilizator",
    addr: 6,
    header: { ua: "Утилізатор", en: "Utilizator", ru: "Утилизатор" },
    comment: {
      ua: "Температура в Утилизаторі",
      en: "Temperature in Utilizator",
      ru: "Температура в Утилизаторе",
    },
  },
]) {
  const dev = new TRP08({
    iface: ifaceW2,
    addr: item.addr,
    id: item.id,
    emulation: true,
    header: item.header,
    comment: item.comment,
  });
  entity.devicesManager.addDevice(dev.id, dev);
}

// --------------  налаштування менеджера термічного процесу ----------------------
let taskThermal = entity.tasksManager.getTask("taskThermal");
// додаємо прилади, що беруть участь в процесі
// console.log("dev3=", dev3.id);
// console.dir(dev3);
// taskThermal.addDevice(furnace);
// taskThermal.addDevice(dev2);

// --------------  налаштування менеджера логування процесу ----------------------
var logger = entity.loggerManager;
let units = { ua: `°C`, en: `°C`, ru: `°C` };
// // ---- додаємо регістр для логування + його опис
// logger.addReg({
//   id: "tT",
//   units,
//   header: {
//     ua: `Ціль`,
//     en: `Goal`,
//     ru: `Цель`,
//   },
//   comment: {
//     ua: `Цільова температура`,
//     en: `Target temperature`,
//     ru: `Заданная температура`,
//   },
//   getValue: async () => {
//     // повинна повертати числове значення регістру
//     let trace = 0,
//       ln = entity.ln + `getValue(tT)::`;
//     let res = await entity.devicesManager
//       .getDevice("trp08furnace")
//       .getParams("tT");
//     if (trace) {
//       console.log(ln + `res.tT=`);
//       console.dir(res.tT);
//     }
//     return res.tT.value;
//   },
// }); //logger.addReg(

// ---- додаємо регістр для логування + його опис
// logger.addReg({
//   id: "T1",
//   units,
//   header: {
//     ua: `Піч`,
//     en: `Furnace`,
//     ru: `Печь`,
//   },
//   comment: {
//     ua: `Поточна температура в печі`,
//     en: `Current temperature in furnace`,
//     ru: `Текущая температура в печи`,
//   },
//   getValue: async () => {
//     // повинна повертати числове значення регістру
//     let t = await entity.devicesManager.getDevice("furnace").getRegister("T1"); //TRM251
//     // let t = await entity.devicesManager.getDevice("furnace").getT(); //TRP08
//     if (t === null || t === undefined) t = -5;
//     return t;
//   },
// }); //logger.addReg(

// ---- додаємо регістр для логування + його опис
// logger.addReg({
//   id: "tT",
//   units,
//   header: {
//     ua: `Ціль`,
//     en: `Goal`,
//     ru: `Цель`,
//   },
//   comment: {
//     ua: `Поточне значення уставки`,
//     en: `Current set point`,
//     ru: `Текущее задание`,
//   },
//   getValue: async () => {
//     // повинна повертати числове значення регістру
//     let t = await entity.devicesManager.getDevice("furnace").getRegister("tT"); //TRM251
//     // let t = await entity.devicesManager.getDevice("furnace").getT(); //TRP08
//     t = t == null || t === undefined ? 0 : t;
//     return t;
//   },
// }); //logger.addReg(
// // ---- додаємо регістр для логування + його опис
// logger.addReg({
//   id: "mode",
//   units,
//   header: {
//     ua: `Стан`,
//     en: `Mode`,
//     ru: `Состояние`,
//   },
//   comment: {
//     ua: `Стан приладу`,
//     en: `Device's mode`,
//     ru: `Состояние прибора`,
//   },
//   getValue: async () => {
//     // повинна повертати числове значення регістру
//     let t = await entity.devicesManager.getDevice("furnace").getRegister("mode"); //TRM251
//     // let t = await entity.devicesManager.getDevice("furnace").getT(); //TRP08
//     return t;
//   },
// }); //logger.addReg(

entity.processManager.afterAll = async function () {
  // функція, що викликається після завершення всієї програми
  // let trace = 1,
  //   ln = entity.ln + `afterAll()::`;
  // if (trace) {
  //   log("w", ln + `entity.id=${entity.id}. Started`);
  //   //console.dir(this, { depth: 1, colors: true });
  // }
  // let dev = this.devicesManager.getDevice("furnace");
  // if (!dev) {
  //   log("e", ln + `Device furnace not found!`);
  //   return;
  // }
  // ---- зупиняємо нагрівання
  // await dev.setOutput(0);
  // await dev.start({ tT: 20, H: 0, Y: 1, o: 2 });
  // await this.devicesManager.getDevice("furnace").stop();
  return;
  // ---- запускаємо менеджер процесів
};

module.exports = entity;

// --------- для контролю створеного об'єкту ------------
trace = 1;
if (trace) {
  console.log(gln + `entity.processManager=`);
  // console.dir(entity.processManager, { depth: 2, colors: true });
  // entity.processManager.afterAll();
}

if (!module.parent) {
  (async () => {
    await dummy(5000);
    let regs = entity.loggerManager.regs;
    while (true) {
      // regs["T1"].getValue().then((res) => {
      //   console.log("T1=", res);
      // });
      // regs["tT"].getValue().then((res) => {
      //   console.log("tT=", res);
      // });
      // regs["T2"].getValue().then((res) => {
      //   console.log("T2=", res);
      // });
      // regs["mode"].getValue().then((res) => {
      //   console.log("mode=", res);
      // });
      await dummy(4000);
    } // while
  })();
}
