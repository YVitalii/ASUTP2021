/**
 * Тести ClassStepGeneralWithDevice.
 * Запуск: node --test ./controllers/ClassStep/tests/testClassStepGeneralWithDevice.js
 */
const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const ClassStepGeneral = require("../ClassStepGeneral.js");
const ClassStepGeneralWithDevice = require("../ClassStepGeneralWithDevice.js");

function device(overrides = {}) {
  return {
    async setRegister() {
      return 1;
    },
    ...overrides,
  };
}

describe("ClassStepGeneralWithDevice", () => {
  it("наслідує ClassStepGeneral і зберігає this.device", () => {
    const manager = device();
    const step = new ClassStepGeneralWithDevice({
      id: "step-device",
      device: manager,
    });

    assert.ok(step instanceof ClassStepGeneral);
    assert.equal(step.device, manager);
    assert.equal(step.state._id, "waiting");
  });

  it("кидає помилку, якщо device відсутній або не об'єкт", () => {
    assert.throws(
      () => new ClassStepGeneralWithDevice({ id: "no-device" }),
      /props.device must be an object/,
    );
    assert.throws(
      () => new ClassStepGeneralWithDevice({ id: "null-device", device: null }),
      /props.device must be an object/,
    );
    assert.throws(
      () => new ClassStepGeneralWithDevice({ id: "str-device", device: "TRP" }),
      /props.device must be an object/,
    );
  });

  it("кидає помилку, якщо device.setRegister не функція", () => {
    assert.throws(
      () => new ClassStepGeneralWithDevice({ id: "no-set", device: {} }),
      /device.setRegister must be a function/,
    );
    assert.throws(
      () =>
        new ClassStepGeneralWithDevice({
          id: "bad-set",
          device: { setRegister: 1 },
        }),
      /device.setRegister must be a function/,
    );
  });
});
