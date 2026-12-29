// Behaviour added or repaired on top of 2.2.14.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { call, sql, sent, resetDb, addPayment, addDeposit, wallet } from "./harness.mjs";

beforeEach(resetDb);

const ALICE = wallet("A");
const BOB = wallet("B");
const DEPOSIT = "c".repeat(64);
const pay = (action, paymentId, extra = {}, user = "alice") => call("payment", { user, body: { action, paymentId, txid: "tx-" + paymentId, ...extra } });
const redeemMeta = { type: "REDEEM_CMX", item: "wafer1", qty: 1, deposit: DEPOSIT, wallet: ALICE };
const orderBody = (id) => ({ order_type: "PHYSICAL_CLAIM", cmxgold_amount: 100, item_label: "Wafer", payment_id: id, wallet_address: ALICE, deposit_tx_hash: DEPOSIT });

test("a boutique checkout finishes when the app sends no gold amount", async () => {
  addPayment("d1", "alice", 129.05, { type: "DIRECT_ORDER", item: "wafer1", qty: 1 });
  assert.equal((await pay("approve", "d1")).status, 200);
  const done = await pay("complete", "d1", { userWallet: ALICE, mintAmount: 0 });
  assert.equal(done.status, 200);
  assert.equal(sent.length, 0);
});

test("redeeming without sending the gold is refused before any charge", async () => {
  addPayment("r1", "alice", 12, redeemMeta);
  assert.equal((await pay("approve", "r1")).status, 400);
});

test("redeeming with the gold in the vault goes through", async () => {
  addDeposit(DEPOSIT, ALICE, 100, "alice");
  addPayment("r1", "alice", 12, redeemMeta);
  assert.equal((await pay("approve", "r1")).status, 200);
  await pay("complete", "r1", { userWallet: ALICE });
  const r = await call("orders", { user: "alice", body: orderBody("r1") });
  assert.equal(r.body.status, "created");
});

test("a redemption with no gold received waits for a staff check", async () => {
  addPayment("r1", "alice", 12, redeemMeta);
  await pay("complete", "r1", { userWallet: ALICE });
  const r = await call("orders", { user: "alice", body: orderBody("r1") });
  assert.equal(r.body.status, "held");
  const [o] = await sql`SELECT status, item_label FROM orders`;
  assert.equal(o.status, "AWAITING_PAYMENT_CHECK");
  assert.match(o.item_label, /Gold not received/);
});

test("one transfer cannot redeem two pieces", async () => {
  addDeposit(DEPOSIT, ALICE, 100, "alice");
  for (const id of ["r1", "r2"]) {
    addPayment(id, "alice", 12, redeemMeta);
    await pay("complete", id, { userWallet: ALICE });
    await call("orders", { user: "alice", body: orderBody(id) });
  }
  const rows = await sql`SELECT status FROM orders ORDER BY id`;
  assert.deepEqual(rows.map((o) => o.status), ["PENDING", "AWAITING_PAYMENT_CHECK"]);
});

test("a typed owner name cannot change the gold bars", async () => {
  const r = await call("vault", { headers: { "x-pi-user": "boss" }, body: { action: "set_bars" } });
  assert.ok(r.status === 401 || r.status === 403);
  assert.equal((await call("vault", { user: "boss", body: { action: "set_bars" } })).status, 200);
});

const holdGold = (user, cmx) => sql`INSERT INTO orders (order_code, pi_username, wallet_address, order_type, cmxgold_amount, item_label, fulfillment_mode) VALUES (${"T-" + user}, ${user}, ${ALICE}, ${"BUY_GOLD"}, ${cmx}, ${"gold"}, ${"COUNTER_PICKUP"})`;

test("voting weight is decided by the server, not the app", async () => {
  await holdGold("alice", 30);
  await call("dao", { method: "GET" });
  const [p] = await sql`SELECT id FROM dao_proposals LIMIT 1`;
  const r = await call("dao", { user: "alice", body: { action: "vote", proposalId: p.id, optionIdx: 0, weightCmx: 999999 } });
  assert.equal(r.status, 200);
  assert.equal(r.body.weight, 30);
});

test("votes need a real sign-in", async () => {
  await holdGold("alice", 30);
  await call("dao", { method: "GET" });
  const [p] = await sql`SELECT id FROM dao_proposals LIMIT 1`;
  const forged = await call("dao", { headers: { "x-pi-user": "alice" }, body: { action: "vote", proposalId: p.id, optionIdx: 0 } });
  assert.equal(forged.status, 401);
  await call("dao", { user: "alice", body: { action: "vote", proposalId: p.id, optionIdx: 0 } });
  const peek = await call("dao", { method: "GET", headers: { "x-pi-user": "alice" } });
  assert.deepEqual(peek.body.myVotes, {});
});

test("a Genesis holder's trade carries no COMEX fee", async () => {
  await sql`INSERT INTO genesis_mints (payment_id, token_id, pi_uid, wallet_pubkey, tx_hash) VALUES (${"g1"}, ${1}, ${"uid-alice"}, ${ALICE}, ${"h"})`;
  addDeposit(DEPOSIT, ALICE, 20, "alice");
  await call("p2p", { user: "alice", body: { cmxgold_amount: 20, price_per_cmx_pi: 1.2, seller_wallet: ALICE, deposit_tx_hash: DEPOSIT } });
  assert.equal((await call("p2p", { method: "GET" })).body.listings[0].no_fee, true);
  const act = (user, action, extra = {}) => call("p2p", { method: "PATCH", user, body: { id: 1, action, ...extra } });
  await act("bob", "LOCK_BUY", { buyer_wallet: BOB });
  await act("bob", "MARK_PAID", { payment_ref: "r" });
  await act("alice", "RELEASE");
  assert.deepEqual(sent, [{ to: BOB, amount: 20 }]);
});
