// Genesis pass holders get their perks, and only they do.
import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { resetDb, call, sql, pass, payments, addPayment, wallet } from "./harness.mjs";

const ALICE = wallet("A");
const hold = (user = "alice") => sql`INSERT INTO genesis_mints (payment_id, token_id, pi_uid, wallet_pubkey, tx_hash) VALUES (${"mint-" + user}, 7, ${"uid-" + user}, ${ALICE}, 'h')`;
const approve = (id, user = "alice") => call("payment", { user, body: { action: "approve", paymentId: id } });
const buy = async (id, amount, user = "alice") => {
  addPayment(id, user, amount, { type: "DIRECT_ORDER", item: "wafer1", qty: 1 });
  await call("payment", { user, body: { action: "complete", paymentId: id, txid: "tx-" + id } });
  Object.assign(payments.get(id).status, { developer_approved: true, transaction_verified: true, developer_completed: true });
  return call("orders", { user, body: { order_type: "BUY_GOLD", cmxgold_amount: 100, payment_id: id } });
};
// Mostly workmanship, so the 10% discount is larger than the price tolerance.
const RING = () => sql`INSERT INTO catalog_items (id, name, purity, category, style, cmx, grams, fee, badge) VALUES ('ring9', 'Ring', '916', 'JEWELLERY', 'RING', 1, 0.01, 100, 'NEW')`;
const ring = (amount) => addPayment("p1", "alice", amount, { type: "DIRECT_ORDER", item: "ring9", qty: 1 });
const FULL = 129;
const WITH_PASS = 127.8; // 10% off the US$12 workmanship

beforeEach(resetDb);

test("only a holder pays less workmanship", async () => {
  await RING();
  ring(91.17);
  assert.equal((await approve("p1")).status, 409);
  await hold();
  assert.equal((await approve("p1")).status, 200);
});

test("a pass that has left the wallet gives no perks", async () => {
  await hold();
  pass.balance = 0;
  await RING();
  ring(91.17);
  assert.equal((await approve("p1")).status, 409);
});

test("a holders-only piece is refused to everyone else", async () => {
  await sql`INSERT INTO catalog_items (id, name, purity, category, style, cmx, grams, fee, badge) VALUES ('vip1', 'Holder Ring', '916', 'JEWELLERY', 'RING', 100, 1, 12, 'GENESIS ONLY')`;
  addPayment("p1", "alice", FULL, { type: "DIRECT_ORDER", item: "vip1", qty: 1 });
  assert.equal((await approve("p1")).status, 400);
  await hold();
  assert.equal((await approve("p1")).status, 200);
});

test("holders earn double reward points", async () => {
  const plain = (await buy("p1", FULL, "bob")).body.loyalty_earned;
  await hold();
  const double = (await buy("p2", WITH_PASS)).body.loyalty_earned;
  assert.equal(double, plain * 2);
});

test("holders' votes count double", async () => {
  await buy("p1", FULL);
  await call("dao", { method: "GET", user: "alice" });
  const vote = () => call("dao", { user: "alice", body: { proposalId: 1, optionIdx: 0 } });
  const plain = Number((await vote()).body.weight);
  await hold();
  assert.equal(Number((await vote()).body.weight), plain * 2);
});
