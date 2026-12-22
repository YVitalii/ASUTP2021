const RealDate = Date;

let installed = false;
let state = null;

function isEmulation(config = {}) {
  return !!(config.emulateDevice || config.emulateDevices);
}

function resolvePeriod(props = {}) {
  if (typeof props.period == "number" && Number.isFinite(props.period)) {
    return props.period;
  }
  if (
    props.entity &&
    typeof props.entity.period == "number" &&
    Number.isFinite(props.entity.period)
  ) {
    return props.entity.period;
  }
  return undefined;
}

function createEmulatedDate(clock) {
  class EmulatedDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) {
        super(clock.currentTime);
      } else {
        super(...args);
      }
    }
  }

  EmulatedDate.now = function now() {
    return clock.currentTime;
  };
  EmulatedDate.parse = RealDate.parse.bind(RealDate);
  EmulatedDate.UTC = RealDate.UTC.bind(RealDate);
  EmulatedDate.period = clock.period;
  EmulatedDate.currentTime = clock.currentTime;
  EmulatedDate.start = function start() {
    clock.currentTime = RealDate.now();
    EmulatedDate.currentTime = clock.currentTime;
    return clock.currentTime;
  };
  EmulatedDate.calculate = function calculate() {
    clock.currentTime += clock.period;
    EmulatedDate.currentTime = clock.currentTime;
    return clock.currentTime;
  };

  return EmulatedDate;
}

/**
 * Підміняє глобальний Date для емуляції.
 * Якщо емуляція вимкнена, нічого не змінює і лишає реальний час.
 *
 * period задається в мілісекундах, як і Date.now().
 *
 * @param {Object} props
 * @param {Object} props.config - config.emulateDevices / config.emulateDevice
 * @param {Object} [props.entity] - entity.period
 * @param {Number} [props.period] - крок модельного часу, мс
 * @returns {Date|Function} поточний Date
 */
function decorateDate(props = {}) {
  const config = props.config || {};
  if (!isEmulation(config)) {
    return Date;
  }

  const period = resolvePeriod(props);
  if (typeof period != "number") {
    throw new Error(
      "decorateDate():: period must be a finite number (props.period or entity.period)"
    );
  }

  if (installed) {
    restoreDate();
  }

  state = {
    period,
    currentTime: RealDate.now(),
  };
  const EmulatedDate = createEmulatedDate(state);
  global.Date = EmulatedDate;
  installed = true;
  EmulatedDate.start();
  return Date;
}

function restoreDate() {
  global.Date = RealDate;
  installed = false;
  state = null;
  return Date;
}

module.exports = {
  decorateDate,
  restoreDate,
  RealDate,
};
