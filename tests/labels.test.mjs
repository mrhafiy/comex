// Customers read words, never the codes the server stores.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { orderView, offerLabel, pickupLabel } from "../src/lib/labels.ts";

const code = /_|[A-Z]{3,}/;
const ORDER_STATUSES = ["AWAITING_PAYMENT_CHECK", "PENDING", "SHIPPED", "COMPLETED", "CANCELLED"];
const WAYS = ["COUNTER_PICKUP", "DELIVERY", "WALLET_MINT", "AUTO_SAVE_VAULT", "BUYBACK_PAYOUT"];

test("every order reads in plain words", () => {
  for (const status of ORDER_STATUSES)
    for (const fulfillment_mode of WAYS)
      for (const order_type of ["BUY_GOLD", "SELL_GOLD", "PHYSICAL_CLAIM"]) {
        const view = orderView({ status, fulfillment_mode, order_type });
        for (const text of [view.status, view.way, ...view.steps]) assert.doesNotMatch(text, code, `${status} ${fulfillment_mode}`);
        assert.ok(view.way, fulfillment_mode);
        assert.ok(view.done <= view.steps.length);
      }
});

test("order progress moves forward and finishes only when done", () => {
  const done = (status) => orderView({ status, fulfillment_mode: "DELIVERY", order_type: "PHYSICAL_CLAIM" }).done;
  assert.deepEqual(["AWAITING_PAYMENT_CHECK", "PENDING", "SHIPPED", "COMPLETED"].map(done), [0, 1, 3, 4]);
});

test("offers and store pickups read in plain words", () => {
  for (const s of ["OPEN", "ESCROW_LOCKED", "PAID_PENDING_RELEASE", "RELEASING", "COMPLETED", "CANCELLED"]) assert.doesNotMatch(offerLabel(s), code, s);
  for (const s of ["PAID_ESCROW", "PIN_VERIFIED", "DISPUTED_FROZEN", "REFUNDED", "RELEASED"]) assert.doesNotMatch(pickupLabel(s), code, s);
});

test("customer screens do not print the raw codes", () => {
  for (const screen of ["VaultTab", "P2PTab", "VendorTab"]) {
    const markup = readFileSync(new URL(`../src/components/${screen}.svelte`, import.meta.url), "utf8");
    assert.doesNotMatch(markup, />[^<>]*\{(?!view\.)\w+\.(status|escrow_status|fulfillment_mode)\}/, screen);
  }
});
