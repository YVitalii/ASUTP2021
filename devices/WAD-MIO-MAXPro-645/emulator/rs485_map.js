function word(value) {
  const buf = Buffer.alloc(2);
  buf.writeUInt16BE(value & 0xffff, 0);
  return buf;
}

function readWord(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 2) {
    throw new Error("register buffer must contain 2 bytes");
  }
  return buffer.readUInt16BE(0);
}

function readOnly(addr) {
  return () => {
    throw new Error(`Register 0x${addr.toString(16)} is read-only`);
  };
}

/**
 * Карта регістрів WAD-MIO-MAXPro-645 за адресами devices/WAD-MIO-MAXPro-645/driver.js.
 * SN=0x0002, AI=0x400B, AO=0x400F, DI=0x4012, DO=0x4014.
 * @param {Object} sim екземпляр емулятора
 */
function createRs485Map(sim) {
  return {
    // 0x0002 SN: старше слово серійного номера, лише читання
    0x0002: {
      get: () => word((sim.SN >>> 16) & 0xffff),
      set: readOnly(0x0002),
    },

    // 0x0003 SN: молодше слово серійного номера, лише читання
    0x0003: {
      get: () => word(sim.SN & 0xffff),
      set: readOnly(0x0003),
    },

    // 0x400B AI: аналоговий вхід ui16, лише читання. AI ← AO
    0x400b: {
      get: () => word(sim.AI),
      set: readOnly(0x400b),
    },

    // 0x400F AO: аналоговий вихід ui16
    0x400f: {
      get: () => word(sim.AO),
      set: (buffer) => {
        sim.AO = readWord(buffer);
        sim.AI = sim.AO;
      },
    },

    // 0x4012 DI: дискретний вхід, лише читання. DI ← DO
    0x4012: {
      get: () => word(sim.DI),
      set: readOnly(0x4012),
    },

    // 0x4014 DO: дискретний вихід 0/1
    0x4014: {
      get: () => word(sim.DO),
      set: (buffer) => {
        const value = readWord(buffer);
        if (value !== 0 && value !== 1) {
          throw new Error("DO must be 0 or 1");
        }
        sim.DO = value;
        sim.DI = sim.DO;
      },
    },
  };
}

module.exports = createRs485Map;
