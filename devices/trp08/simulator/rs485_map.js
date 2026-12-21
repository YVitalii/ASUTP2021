const {
  NumberToBCD,
  BCDtoNumber,
  BCDtoMinutes,
  MinutesToBCD,
} = require("./bcd.js");

function word(value) {
  const buf = Buffer.alloc(2);
  buf.writeUInt16BE(value, 0);
  return buf;
}

function readWord(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 2)
    throw new Error("register buffer must contain 2 bytes");
  return buffer.readUInt16BE(0);
}

/** 4 розпаковані цифри → слово приладу: [0x01,0x02,0x05,0x05] → [0x12,0x55] */
function packBCD(unpacked) {
  return Buffer.from([
    (unpacked[0] << 4) | unpacked[1],
    (unpacked[2] << 4) | unpacked[3],
  ]);
}

/** Слово приладу → 4 розпаковані цифри: [0x12,0x55] → [0x01,0x02,0x05,0x05] */
function unpackBCD(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 2)
    throw new Error("BCD register buffer must contain 2 bytes");
  return Buffer.from([
    buffer[0] >> 4,
    buffer[0] & 0x0f,
    buffer[1] >> 4,
    buffer[1] & 0x0f,
  ]);
}

function numberFromPackedBCD(buffer) {
  return BCDtoNumber(unpackBCD(buffer));
}

function minutesFromPackedBCD(buffer) {
  return BCDtoMinutes(unpackBCD(buffer));
}

function readOnly(addr) {
  return () => {
    throw new Error(`Register 0x${addr.toString(16)} is read-only`);
  };
}

function isRunning(sim) {
  const state = sim.thermoRegulator.state;
  return state === "heating" || state === "holding";
}

/**
 * Карта регістрів ТРП-08 за описами devices/trp08/driverOld.js.
 * Адреси й формати: state, T, timer, regMode, tT, H, Y, o, ti, td, u.
 * @param {Object} sim екземпляр Trp08Simulator
 */
function createRs485Map(sim) {
  const regs = sim.thermoRegulator.regs;

  return {
    // 0x0000 state: читання 7=стоп, 23=пуск, 71=аварія;
    // запис 17=пуск, 1=стоп
    0x0000: {
      get: () => {
        if (sim.thermoRegulator.state === "error") return word(71);
        if (isRunning(sim)) return word(23);
        return word(7);
      },
      set: (buffer) => {
        const value = readWord(buffer);
        if (value === 17) {
          const state = sim.thermoRegulator.state;
          if (state === "waiting" || state === "finished") {
            sim.thermoRegulator.regs.T = sim.furnaceModel.getT();
            sim.thermoRegulator.start();
          }
          return;
        }
        if (value === 1) {
          sim.thermoRegulator.stop();
          return;
        }
        throw new Error("state can be 17-start or 1-stop");
      },
    },

    // 0x0001 T: поточна температура, BCD, лише читання
    0x0001: {
      get: () => packBCD(NumberToBCD(Math.round(sim.furnaceModel.getT()))),
      set: readOnly(0x0001),
    },

    // 0x0002 timer: час від пуску кроку, формат години.хвилини, лише читання
    0x0002: {
      get: () => {
        const minutes = Math.floor((regs.timer || 0) / 60000);
        return packBCD(MinutesToBCD(minutes));
      },
      set: readOnly(0x0002),
    },

    // 0x0003 regMode: 0 вимкнено, 1 ПІД, 2 позиційний, 3 зворотний.
    // У режимі пуск лише читання.
    0x0003: {
      get: () => word(regs.regMode),
      set: (buffer) => {
        if (isRunning(sim))
          throw new Error("regMode can be written only in stop mode");
        const value = readWord(buffer);
        if (value < 0 || value > 3)
          throw new Error("regMode must be 0..3");
        regs.regMode = value;
      },
    },

    // 0x0100 tT: задана температура, BCD
    0x0100: {
      get: () => packBCD(NumberToBCD(regs.tT)),
      set: (buffer) => {
        regs.tT = numberFromPackedBCD(buffer);
      },
    },

    // 0x0120 H: час розігріву, години.хвилини
    0x0120: {
      get: () => packBCD(MinutesToBCD(regs.H)),
      set: (buffer) => {
        regs.H = minutesFromPackedBCD(buffer);
      },
    },

    // 0x0140 Y: час витримки, години.хвилини
    0x0140: {
      get: () => packBCD(MinutesToBCD(regs.Y)),
      set: (buffer) => {
        regs.Y = minutesFromPackedBCD(buffer);
      },
    },

    // 0x0160 o: підсилення ПІД або гістерезис, BCD
    0x0160: {
      get: () => packBCD(NumberToBCD(regs.o)),
      set: (buffer) => {
        regs.o = numberFromPackedBCD(buffer);
      },
    },

    // 0x0180 ti: час інтегрування, BCD
    0x0180: {
      get: () => packBCD(NumberToBCD(regs.ti)),
      set: (buffer) => {
        regs.ti = numberFromPackedBCD(buffer);
      },
    },

    // 0x01a0 td: час диференціювання, BCD
    0x01a0: {
      get: () => packBCD(NumberToBCD(regs.td)),
      set: (buffer) => {
        regs.td = numberFromPackedBCD(buffer);
      },
    },

    // 0x01c0 u: зміщення ПІД, BCD, 0..99
    0x01c0: {
      get: () => packBCD(NumberToBCD(sim.u)),
      set: (buffer) => {
        const value = numberFromPackedBCD(buffer);
        if (value > 99) throw new Error("u must be 0..99");
        sim.u = value;
      },
    },
  };
}

module.exports = createRs485Map;
