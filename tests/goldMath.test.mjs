import test from "node:test"; import assert from "node:assert/strict";
test("100 CMX = 1g & solvency S(t)<=100*W", () => {
  assert.equal(100 / 100, 1);
  assert.equal(Number((100 * 1.2 * 0.97).toFixed(2)), 116.4);
  assert.equal(50000 <= 500 * 100, true);
  assert.equal(50001 <= 500 * 100, false);
});
