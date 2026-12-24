/** Описи регістрів менеджера ТРП-08 для ClassDevManagerGeneral.addRegister() */

const units = require("../../config.js").units;

const minutes = { ua: `хв`, en: `min`, ru: `мин` };

module.exports = [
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
];
