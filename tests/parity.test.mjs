// The app shows a price; the server checks it. They must agree to the last digit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as app from "../src/lib/money.ts";

const server = createRequire(import.meta.url)("../api/_lib/money.js");

test("app and server charge the same shop price", () => {
  for (const mode of ["REDEEM_CMX", "DIRECT_ORDER"])
    for (const unit of [0.85, 1.17, 1.33])
      for (const qty of [1, 3])
        for (const loyaltyCmx of [0, 0.25, 7, 100000]) {
          const input = { mode, cmx: 500, fee: 38, qty, unit, loyaltyCmx };
          assert.deepEqual(app.shopCharge(input), server.shopCharge(input), JSON.stringify(input));
        }
});

test("app and server turn dollars into the same Pi amount", () => {
  for (const [usd, rate] of [[0.001, 1], [11.7, 1], [11.7, 0.85], [529, 0.31]])
    assert.equal(app.piFromUsd(usd, rate), server.piFromUsd(usd, rate));
});

test("loyalty rebate is 0.25% with a small floor", () => {
  assert.equal(server.rebateCmx(100), 0.25);
  assert.equal(server.rebateCmx(0.1), 0.0005);
});

test("app and server charge the same delivery fee", () => {
  const couriers = app.COURIERS;
  assert.deepEqual(couriers, server.couriers);
  for (const courier of couriers)
    for (const unit of [0.85, 1.17])
      for (const qty of [1, 3]) {
        const parcel = { cmx: 500, fee: 38, qty, unit };
        assert.equal(app.courierUsd(courier, parcel), server.courierUsd(courier, parcel));
      }
});

test("app and server give the same pass discount", () => {
  for (const fee of [0, 12, 28, 45.55])
    for (const holder of [true, false]) assert.equal(app.holderFee(fee, holder), server.holderFee(fee, holder));
});
