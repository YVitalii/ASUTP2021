const Furnace = require("../../../furnaceModel/ClassFurnaceModel");
const furnace = new Furnace({
  power: 7000,
});

const getPV = async () => {
  return furnace.getTSync();
};

const setOutput = async (output) => {
  return furnace.setPower(output);
};

const ClassPid = require("../../../../controllers/PID/ClassPIDregulator");

const pid = new ClassPid({
  id: "pid_furnace",
  kp: 1,
  ki: 0.1,
  kd: 0.01,
  autoCalculation: false,
  inputRange: { min: 0, max: 1000 },
  getPV,
  setOutput,
});

module.exports = {
  pid,
  furnace,
};
