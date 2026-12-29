/** Описи регістрів менеджера WAD-MIO-MAXPro-645 для ClassDevManagerGeneral.addRegister() */

const { percent } = require("../../config.js").units;

module.exports = [
  {
    id: "SN",
    header: { ua: `Серійний номер`, en: `Serial number`, ru: `Серийный номер` },
    comment: {
      ua: `Серійний номер приладу`,
      en: `Device serial number`,
      ru: `Серийный номер прибора`,
    },
    type: "number",
    readonly: true,
    obsolescence: 3600,
  },
  {
    id: "AI",
    header: {
      ua: `Аналоговий вхід`,
      en: `Analog input`,
      ru: `Аналоговый вход`,
    },
    comment: {
      ua: `Поточне значення аналогового входу`,
      en: `Current analog input value`,
      ru: `Текущее значение аналогового входа`,
    },
    units: percent,
    type: "number",
    min: 0,
    max: 100,
    readonly: true,
    obsolescence: 30,
  },
  {
    id: "AO",
    header: {
      ua: `Аналоговий вихід`,
      en: `Analog output`,
      ru: `Аналоговый выход`,
    },
    comment: {
      ua: `Поточне завдання аналогового виходу`,
      en: `Analog output setpoint`,
      ru: `Текущее задание аналогового выхода`,
    },
    units: percent,
    type: "number",
    min: 0,
    max: 100,
    obsolescence: 30,
  },
  {
    id: "DI",
    header: {
      ua: `Дискретний вхід`,
      en: `Digital input`,
      ru: `Дискретный вход`,
    },
    comment: {
      ua: `Поточне значення дискретного входу`,
      en: `Current digital input value`,
      ru: `Текущее значение дискретного входа`,
    },
    type: "lamp",
    min: 0,
    max: 1,
    readonly: true,
    obsolescence: 30,
  },
  {
    id: "DO",
    header: {
      ua: `Дискретний вихід`,
      en: `Digital output`,
      ru: `Дискретный выход`,
    },
    comment: {
      ua: `Поточне значення дискретного виходу`,
      en: `Current digital output value`,
      ru: `Текущее значение дискретного выхода`,
    },
    type: "switch",
    min: 0,
    max: 1,
    obsolescence: 30,
  },
];
