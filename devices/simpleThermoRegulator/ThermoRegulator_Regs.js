const HeatingStep = require("./HeatingStep");
const HoldingStep = require("./HoldingStep");

function defaultRegs() {
  return {
    tT: 100,
    H: 100,
    Y: 100,
    regMode: 1,
    o: 2,
    ti: 0,
    td: 0,
  };
}

function num(value, name) {
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`${name} must be a finite number`);
  return n;
}

function buildRegs(host) {
  const field = (name, set) => ({
    enumerable: true,
    get() {
      return host["_" + name];
    },
    set(value) {
      set(num(value, name));
    },
  });

  host.regs = {};
  Object.defineProperties(host.regs, {
    tT: field("tT", (v) => {
      host._tT = v;
      if (host.activeStep != null) host.activeStep.setPoint = v;
    }),
    H: field("H", (v) => {
      host._H = v;
      const step = host.activeStep;
      if (step && (step.id == "heating" || step instanceof HeatingStep))
        step.H = v;
    }),
    Y: field("Y", (v) => {
      host._Y = v;
      const step = host.activeStep;
      if (step && (step.id == "holding" || step instanceof HoldingStep))
        step.Y = v;
    }),
    o: field("o", (v) => {
      host._o = v;
      if (host.regulator.id == "pid") host.pid.kp = v;
      else if (host.regulator.id == "poz")
        host.poz.dSP = { min: -Math.abs(v), max: 0 };
    }),
    ti: field("ti", (v) => {
      host._ti = v;
      if (host.regulator.id == "pid") host.pid.ki = v;
    }),
    td: field("td", (v) => {
      host._td = v;
      if (host.regulator.id == "pid") host.pid.kd = v;
    }),
    regMode: {
      enumerable: true,
      get() {
        return host._regMode;
      },
      set(value) {
        if (value === 1 || value === "pid") {
          host._regMode = 1;
          host.regulator = host.pid;
        } else if (value === 2 || value === "poz") {
          host._regMode = 2;
          host.regulator = host.poz;
        } else throw new Error("Invalid regMode");
        if (host.heatingStep) host.heatingStep.regulator = host.regulator;
        if (host.holdingStep) host.holdingStep.regulator = host.regulator;
      },
    },
    timer: {
      enumerable: true,
      get() {
        return host.activeStep != null ? host.activeStep.timer : 0;
      },
      set() {
        // значення береться з activeStep.timer
      },
    },
    T: {
      enumerable: true,
      get() {
        return host._T !== undefined
          ? host._T
          : host.regulator.processValue;
      },
      set(value) {
        host._T = num(value, "T");
        if (host.state == "heating" || host.state == "holding")
          host.regulator.processValue = host._T;
      },
    },
    maxT: {
      enumerable: true,
      get() {
        return host.maxT;
      },
      set(value) {
        host.maxT = num(value, "maxT");
      },
    },
  });
}

module.exports = { buildRegs, defaultRegs };
