const Furnace = require("./ClassFurnaceModel");

const nominal = {
  initialTemperature: 20,
  ambientTemperature: 20,
  power: 55000,
};

function vary(value, spread = 0.15) {
  return value * (1 + (Math.random() * 2 - 1) * spread);
}

function defaultFurnace() {
  return new Furnace({
    initialTemperature: nominal.initialTemperature,
    ambientTemperature: nominal.ambientTemperature,
    power: vary(nominal.power),
  });
}

module.exports = defaultFurnace;
