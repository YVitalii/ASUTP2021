const Furnace = require("../../../furnaceModel/ClassFurnaceModel");
const furnace = new Furnace({
  power: 7000,
});

const ClassPid = require("../../../../controllers/PID/ClassPIDregulator");

const pid = new ClassPid({
  id: "pid_furnace",
  kp: 1,
  ki: 0.1,
  kd: 0.01,
  inputRange: { min: 0, max: 1000 },
});

module.exports = {
  pid,
  furnace,
};
