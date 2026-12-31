import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const {
  ORDER_TRANSITIONS,
  P2P_TRANSITIONS,
  canTransition,
  assertTransition
} = require("../shared/state-machines.js");

test("order state machine allows valid lifecycle transitions", () => {
  assert.equal(canTransition(ORDER_TRANSITIONS, "PENDING", "PAID_ESCROW"), true);
  assert.equal(canTransition(ORDER_TRANSITIONS, "PENDING", "AWAITING_PAYMENT_CHECK"), true);
  assert.equal(canTransition(ORDER_TRANSITIONS, "PENDING", "SHIPPED"), true);
  assert.equal(canTransition(ORDER_TRANSITIONS, "PENDING", "COMPLETED"), true);
  assert.equal(canTransition(ORDER_TRANSITIONS, "AWAITING_PAYMENT_CHECK", "PENDING"), true);
  assert.equal(canTransition(ORDER_TRANSITIONS, "AWAITING_PAYMENT_CHECK", "COMPLETED"), false);
  assert.equal(assertTransition(ORDER_TRANSITIONS, "PAID_ESCROW", "COMPLETED", "order"), "COMPLETED");
});

test("order state machine blocks transitions out of terminal states", () => {
  assert.equal(canTransition(ORDER_TRANSITIONS, "COMPLETED", "PENDING"), false);
  assert.equal(canTransition(ORDER_TRANSITIONS, "CANCELLED", "COMPLETED"), false);
  assert.throws(
    () => assertTransition(ORDER_TRANSITIONS, "COMPLETED", "CANCELLED", "order"),
    { code: "INVALID_TRANSITION" }
  );
});

test("P2P escrow state machine allows release, cancel, rollback, and dispute paths", () => {
  assert.equal(canTransition(P2P_TRANSITIONS, "OPEN", "ESCROW_LOCKED"), true);
  assert.equal(canTransition(P2P_TRANSITIONS, "OPEN", "RELEASING"), true);
  assert.equal(canTransition(P2P_TRANSITIONS, "ESCROW_LOCKED", "PAID_PENDING_RELEASE"), true);
  assert.equal(canTransition(P2P_TRANSITIONS, "PAID_PENDING_RELEASE", "RELEASING"), true);
  assert.equal(canTransition(P2P_TRANSITIONS, "RELEASING", "COMPLETED"), true);
  assert.equal(canTransition(P2P_TRANSITIONS, "RELEASING", "CANCELLED"), true);
  assert.equal(canTransition(P2P_TRANSITIONS, "RELEASING", "ESCROW_LOCKED"), true);
  assert.equal(canTransition(P2P_TRANSITIONS, "ESCROW_LOCKED", "DISPUTED"), true);
});

test("P2P escrow state machine blocks illegal jumps", () => {
  assert.equal(canTransition(P2P_TRANSITIONS, "OPEN", "COMPLETED"), false);
  assert.equal(canTransition(P2P_TRANSITIONS, "COMPLETED", "DISPUTED"), false);
  assert.throws(
    () => assertTransition(P2P_TRANSITIONS, "OPEN", "COMPLETED", "p2p"),
    { code: "INVALID_TRANSITION" }
  );
});
