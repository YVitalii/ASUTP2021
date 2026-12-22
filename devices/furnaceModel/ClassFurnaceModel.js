const PhysicalFurnace = require("./furnaceModel.js");

/**
 * Обгортка над фізичною моделлю печі.
 * Температуру модель сама не рахує: наступний крок робить зовнішній виклик calculate().
 */
class Furnace {
  /**
   * @param {Object} props
   * @property {String} [props.id]
   * @property {String} [props.ln]
   * @property {Number} [props.power=55000] потужність нагрівачів, Вт (55 кВт)
   * @property {Number} [props.heatersPow] потужність нагрівачів, кВт; інакше power/1000
   * @property {Number} [props.heatersWeight]
   * @property {Number} [props.furnaceWeight]
   * @property {Number} [props.furnaceMaxT]
   * @property {Number} [props.maxT] межа температури, °C; іде в furnaceMaxT
   * @property {Number} [props.furnaceMaxLoss]
   * @property {Number} [props.deltaTime=2] с, крок моделі
   * @property {Number} [props.period] те саме, що deltaTime
   */
  constructor(props = {}) {
    this.id = props.id;
    this.ln = props.ln ? props.ln : this.id ? this.id + "::" : "FurnaceModel::";
    this.deltaTime = props.deltaTime
      ? props.deltaTime
      : props.period
        ? props.period
        : 2;
    this.power = props.power ? props.power : 55000;
    this.ambientTemperature = 20;
    this.heatingPower = 0;
    this.heatersPow = props.heatersPow ? props.heatersPow : this.power / 1000;
    this.heatersWeight = props.heatersWeight;
    this.furnaceWeight = props.furnaceWeight;
    this.furnaceMaxLoss = props.furnaceMaxLoss;
    this.maxT =
      typeof props.maxT == "number" && Number.isFinite(props.maxT)
        ? props.maxT
        : typeof props.furnaceMaxT == "number" && Number.isFinite(props.furnaceMaxT)
          ? props.furnaceMaxT
          : undefined;

    this.buildModel();
    this.period = this.model.period;
    // Нова модель стартує з 20 °C і не приймає початкову температуру.
    this.currentTemperature = 20;
  }

  /** Збирає фізичну модель з поточних параметрів. */
  buildModel() {
    this.model = new PhysicalFurnace({
      heatersPow: this.heatersPow,
      heatersWeight: this.heatersWeight,
      furnaceWeight: this.furnaceWeight,
      furnaceMaxT: this.maxT,
      furnaceMaxLoss: this.furnaceMaxLoss,
      period: this.deltaTime,
    });
  }

  /**
   * Ставить межу температури регулятора в модель печі.
   * @param {Number} maxT °C
   */
  setMaxT(maxT) {
    if (typeof maxT != "number" || !Number.isFinite(maxT)) return;
    if (this.maxT == maxT) return;
    this.maxT = maxT;
    this.buildModel();
    this.currentTemperature = 20;
  }

  /**
   * Ставить той самий крок часу, що й у емулятора.
   * @param {Number} period с
   */
  setPeriod(period) {
    this.deltaTime = period;
    this.period = period;
    this.model.period = period;
  }

  /**
   * Один крок фізичної моделі. Викликає зовнішній код.
   * @returns {Number} температура печі після кроку, °C
   */
  calculate() {
    this.currentTemperature = this.model.getT();
    return this.currentTemperature;
  }

  /**
   * @param {Number} power потужність нагрівача, %
   * @returns {Number}
   */
  setHeatingPower(power) {
    power = power < 0 ? 0 : power;
    power = power > 100 ? 100 : power;
    this.heatingPower = (power / 100) * this.power;
    this.model.heat(power);
    return power;
  }

  /**
   * Поточна температура без кроку моделі.
   * @returns {Number}
   */
  getT() {
    return this.currentTemperature;
  }
}

if (!module.parent) {
  const furnace = new Furnace({
    power: 55000,
    deltaTime: 2,
  });

  furnace.setHeatingPower(50);
  for (let i = 0; i < 10; i++) {
    furnace.calculate();
    console.log(
      `Time: ${i + 1}, Temperature: ${furnace.getT().toFixed(2)}°C`,
    );
  }
}

module.exports = Furnace;
