// node ./devices/trp08/tests/trp08emulator_createTest.js
// Створює iface, реєструє емулятор ТРП-08 і опитує його регістри.

const IfaceRS485 = require("../../../rs485/class_RS485_iface_real.js");
const Emulator = require("../emulator");
const driver = require("../driver.js");
const dummy = require("../../../tools/dummy.js").dummyPromise;

const addr = 1;
const regs = [
  "state",
  "T",
  "timer",
  "regMode",
  "tT",
  "H",
  "Y",
  "o",
  "ti",
  "td",
  "u",
];

async function waitPort(iface) {
  for (let i = 0; i < 50; i++) {
    if (iface.isOpened) return;
    await dummy(100);
  }
  throw new Error("Порт iface не відкрився");
}

async function main() {
  const iface = new IfaceRS485("fake", {
    id: "trp08emu",
    baudRate: 2400,
    timeoutBetweenCalls: 50,
  });
  await waitPort(iface);

  const emulator = new Emulator({ addr, id: "trp08_e" });
  iface.addDevice(emulator);

  const values = {};
  for (const regName of regs) {
    const res = await driver.getRegPromise({
      iface,
      devAddr: addr,
      regName,
    });
    values[regName] = res[0].value;
    console.log(`${regName}=${res[0].value} ${res[0].note || ""}`);
  }

  if (values.state !== 7) throw new Error(`state має бути 7, отримано ${values.state}`);
  if (values.T !== 20) throw new Error(`T має бути 20, отримано ${values.T}`);
  if (values.tT !== 100) throw new Error(`tT має бути 100, отримано ${values.tT}`);

  console.log("Опит регістрів емулятора пройшов");
  iface.closePort();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
