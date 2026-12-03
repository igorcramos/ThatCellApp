const { test } = require("node:test");
const assert = require("node:assert/strict");
const { calculate } = require("../antibody-dilution.js");

const ratio = (overrides = {}) => calculate({
  mode: "ratio", ratio: "1:200", finalVolume: "1,0", volumeUnit: "mL", ...overrides,
});
const concentration = (overrides = {}) => calculate({
  mode: "concentration", stockConcentration: "1,5", stockUnit: "mg/mL",
  finalConcentration: "3,0", finalUnit: "ug/mL",
  finalVolume: "250", volumeUnit: "uL", ...overrides,
});

test("1:200 is stock divided by the total volume, not by diluent volume", () => {
  assert.deepEqual(ratio(), { stock: 5, diluent: 995, total: 1000, small: false });
  assert.deepEqual(ratio({ ratio: " 1 : 1 " }), { stock: 1000, diluent: 0, total: 1000, small: false });
});

test("ratio accepts decimal fractions and flags volumes below one microliter", () => {
  assert.deepEqual(ratio({ ratio: "1:2,5", finalVolume: ",5", volumeUnit: "uL" }),
    { stock: 0.2, diluent: 0.3, total: 0.5, small: true });
});

test("concentration mode converts mass-concentration units and final volume", () => {
  assert.deepEqual(concentration(), { stock: 0.5, diluent: 249.5, total: 250, small: true });
  assert.deepEqual(concentration({ finalConcentration: "3000", finalUnit: "ng/mL" }),
    { stock: 0.5, diluent: 249.5, total: 250, small: true });
  assert.deepEqual(concentration({ finalConcentration: "1500" }),
    { stock: 250, diluent: 0, total: 250, small: false });
});

test("rejects nonpositive, malformed, ambiguous and mixed-domain quantities", () => {
  for (const finalVolume of ["0", "-1", "1.234,5", "1,2,3", "1e3", "1 liter", "Infinity", ""]) {
    assert.equal(ratio({ finalVolume }).error, "volumeError");
  }
  assert.equal(ratio({ volumeUnit: "mg/mL" }).error, "volumeError");
  for (const value of ["1", "1:0", "1:-2", "1:0,9", "10:100", "1:2:3", "1:", "1/200"]) {
    assert.equal(ratio({ ratio: value }).error, "ratioError");
  }
  for (const finalConcentration of ["0", "-2", "INVALID"]) {
    assert.equal(concentration({ finalConcentration }).error, "concentrationError");
  }
  assert.equal(concentration({ finalUnit: "mM" }).error, "concentrationError");
  assert.equal(concentration({ finalUnit: "mL" }).error, "concentrationError");
  assert.equal(concentration({ finalUnit: "__proto__" }).error, "concentrationError");
  assert.equal(concentration({ finalConcentration: "1501" }).error, "stockError");
  assert.equal(concentration({ mode: "UNKNOWN" }).error, "modeError");
});
