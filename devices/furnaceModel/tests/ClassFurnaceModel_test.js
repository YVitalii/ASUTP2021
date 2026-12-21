// cd ./devices/furnaceModel
// supervisor --watch './,./tests'  --extensions 'js,pug' --timestamp --no-restart-on exit ./tests/ClassFurnaceModel_test.js

const ClassFurnaceModel = require("../ClassFurnaceModel.js");

const furnace = new ClassFurnaceModel({
  power: 55000,
});

console.log("furnace=", furnace);

(async () => {
  furnace.setHeatingPower(30);
  furnace.calculate();
})();

setTimeout(() => {
  furnace.setHeatingPower(0);
}, 5 * 60 * 1000);
