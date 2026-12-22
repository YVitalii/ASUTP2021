const Furnace = require("./ClassFurnaceModel");

const nominal = {
  initialTemperature: 20,
  ambientTemperature: 20,
  power: 55000,
};

function vary(value, spread = 0.15) {
  return value * (1 + (Math.random() * 2 - 1) * spread);
}

function defaultFurnace(props = {}) {
  const settings = typeof props == "number" ? { period: props } : props || {};
  const period =
    typeof settings.period == "number" ? settings.period : undefined;
  const maxT =
    typeof settings.maxT == "number" && Number.isFinite(settings.maxT)
      ? settings.maxT
      : undefined;
  return new Furnace({
    initialTemperature: nominal.initialTemperature,
    ambientTemperature: nominal.ambientTemperature,
    power: vary(nominal.power),
    period,
    maxT,
  });
}

module.exports = defaultFurnace;
