// Offers paid in Pi: the buyer pays the seller directly, and the gold moves only when
// that payment is found on the blockchain.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { call, sql, sent, resetDb, addDeposit, addPiPayment, chain, wallet } from "./harness.mjs";

const { Horizon } = createRequire(import.meta.url)("./fakes/stellar.js");

beforeEach(resetDb);

const ALICE = wallet("A");
const BOB = wallet("B");
const hash = (letter) => letter.repeat(64);

const post = (depositHash = hash("a")) => {
  addDeposit(depositHash, ALICE, 20, "alice");
  return call("p2p", { user: "alice", body: { cmxgold_amount: 20, price_per_cmx_pi: 1.2, seller_wallet: ALICE, deposit_tx_hash: depositHash } });
};
const act = (user, action, extra = {}, id = 1) => call("p2p", { method: "PATCH", user, body: { id, action, ...extra } });
const lock = (user = "bob", id = 1) => act(user, "LOCK_BUY", { buyer_wallet: BOB }, id);
const see = async (user) => (await call("p2p", { method: "GET", user })).body.listings[0];
const offer = async () => (await sql`SELECT status, payment_ref FROM p2p_listings WHERE id = 1`)[0];
const reserved = async () => {
  await post();
  await lock();
  return (await see("bob")).pay;
};

test("only the buyer is told where to pay, how much and with which note", async () => {
  const pay = await reserved();
  assert.equal(pay.to, ALICE);
  assert.equal(pay.amount, 24);
  assert.ok(pay.note);
  for (const user of [null, "alice", "carl"]) {
    const seen = await see(user);
    assert.equal(seen.pay, undefined);
    assert.equal(seen.seller_wallet, undefined);
  }
});

test("gold stays put until the right amount arrives with the right note", async () => {
  const pay = await reserved();
  assert.equal((await act("bob", "CHECK_PAYMENT")).status, 409);
  addPiPayment(hash("b"), BOB, ALICE, pay.amount - 1, pay.note);
  addPiPayment(hash("c"), BOB, ALICE, pay.amount, "123");
  addPiPayment(hash("d"), BOB, BOB, pay.amount, pay.note);
  assert.equal((await act("bob", "CHECK_PAYMENT")).status, 409);
  assert.equal(sent.length, 0);
  assert.equal((await offer()).status, "ESCROW_LOCKED");
});

test("a found payment sends the gold to the buyer, once", async () => {
  const pay = await reserved();
  addPiPayment(hash("b"), BOB, ALICE, pay.amount, pay.note);
  assert.equal((await act("carl", "CHECK_PAYMENT")).status, 403);
  assert.equal((await act("bob", "CHECK_PAYMENT")).status, 200);
  assert.equal((await act("bob", "CHECK_PAYMENT")).status, 409);
  assert.deepEqual(sent, [{ to: BOB, amount: 19.8 }]);
  assert.deepEqual(await offer(), { status: "COMPLETED", payment_ref: hash("b") });
});

test("nothing moves while the blockchain cannot be read", async () => {
  await reserved();
  chain.down = true;
  assert.equal((await act("bob", "CHECK_PAYMENT")).status, 503);
  assert.equal((await act("bob", "BACK_OUT")).status, 503);
  assert.equal((await act("boss", "CANCEL")).status, 503);
  assert.equal(sent.length, 0);
  assert.equal((await offer()).status, "ESCROW_LOCKED");
});

test("a buyer can back out before paying, but not after", async () => {
  const pay = await reserved();
  assert.equal((await act("alice", "BACK_OUT")).status, 403);
  assert.equal((await act("bob", "BACK_OUT")).status, 200);
  assert.equal((await offer()).status, "OPEN");

  await lock();
  addPiPayment(hash("b"), BOB, ALICE, pay.amount, pay.note);
  assert.equal((await act("bob", "BACK_OUT")).status, 409);
});

test("a paid offer cannot be cancelled back to the seller", async () => {
  const pay = await reserved();
  addPiPayment(hash("b"), BOB, ALICE, pay.amount, pay.note);
  assert.equal((await act("boss", "CANCEL")).status, 409);
  assert.equal(sent.length, 0);
});

test("one buyer cannot tie up several offers", async () => {
  await reserved();
  await post(hash("e"));
  assert.equal((await lock("bob", 2)).status, 409);
  await act("bob", "MARK_PAID");
  assert.equal((await lock("bob", 2)).status, 409);
  assert.equal((await lock("carl", 2)).status, 200);
});

// What the blockchain says about a wallet, for one test at a time.
const walletLooksLike = (t, loadAccount) => t.mock.method(Horizon.Server.prototype, "loadAccount", loadAccount);
const noGoldSlot = async () => ({ balances: [] });
const fails = (status) => async () => {
  throw Object.assign(new Error("horizon " + status), { response: { status } });
};

test("a buyer whose wallet cannot hold gold cannot reserve, so cannot pay", async (t) => {
  await post();
  for (const [loadAccount, status] of [[noGoldSlot, 409], [fails(404), 409], [fails(500), 503]]) {
    const stub = walletLooksLike(t, loadAccount);
    const res = await lock();
    assert.equal(res.status, status);
    assert.equal((await offer()).status, "OPEN");
    assert.equal((await see("bob")).pay, undefined);
    stub.mock.restore();
  }
  assert.equal((await lock()).status, 200);
});

test("a payment to a wallet that stopped being ready is kept, and the gold follows", async (t) => {
  const pay = await reserved();
  addPiPayment(hash("b"), BOB, ALICE, pay.amount, pay.note);
  const stub = walletLooksLike(t, noGoldSlot);
  const res = await act("bob", "CHECK_PAYMENT");
  assert.equal(res.status, 409);
  assert.match(res.body.error, /tap Check Payment again/);
  assert.equal(sent.length, 0);
  assert.deepEqual(await offer(), { status: "ESCROW_LOCKED", payment_ref: hash("b") });
  assert.equal((await act("bob", "BACK_OUT")).status, 409);
  assert.equal((await act("boss", "CANCEL")).status, 409);

  stub.mock.restore();
  assert.equal((await act("bob", "CHECK_PAYMENT")).status, 200);
  assert.deepEqual(sent, [{ to: BOB, amount: 19.8 }]);
});
