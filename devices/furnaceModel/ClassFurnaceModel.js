const PhysicalFurnace = require("./furnaceModel.js");

/**
 * Обгортка над фізичною моделлю печі.
 * Температуру модель сама не рахує: наступний крок робить зовнішній виклик calculate().
 */
class Furnace {
  /**
   * @param {Object} props
   * @property {String} [props.ln]
   * @property {Number} [props.power=55000] потужність нагрівачів, Вт (55 кВт)
   * @property {Number} [props.heatersPow] потужність нагрівачів, кВт; інакше power/1000
   * @property {Number} [props.heatersWeight]
   * @property {Number} [props.furnaceWeight]
   * @property {Number} [props.furnaceMaxT]
   * @property {Number} [props.furnaceMaxLoss]
   * @property {Number} [props.deltaTime=2] с, крок моделі
   * @property {Number} [props.period] те саме, що deltaTime
   */
  constructor(props = {}) {
    this.ln = props.ln ? props.ln : "FurnaceModel::";
    this.deltaTime = props.deltaTime
      ? props.deltaTime
      : props.period
        ? props.period
        : 2;
    this.power = props.power ? props.power : 55000;
    this.ambientTemperature = 20;
    this.heatingPower = 0;

    const heatersPow = props.heatersPow ? props.heatersPow : this.power / 1000;
    this.model = new PhysicalFurnace({
      heatersPow,
      heatersWeight: props.heatersWeight,
      furnaceWeight: props.furnaceWeight,
      furnaceMaxT: props.furnaceMaxT,
      furnaceMaxLoss: props.furnaceMaxLoss,
      period: this.deltaTime,
    });
    this.period = this.model.period;
    // Нова модель стартує з 20 °C і не приймає початкову температуру.
    this.currentTemperature = 20;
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
