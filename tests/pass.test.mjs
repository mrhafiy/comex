import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { call, sql, pass, payments, resetDb, addPayment, wallet } from "./harness.mjs";

beforeEach(resetDb);

const ALICE = wallet("A");
const buyPass = (id = "g1", user = "alice") => addPayment(id, user, 3.14, { type: "GENESIS_314K_MINT", userWallet: ALICE });
const perks = (user, action, extra = {}) => call("perks", { user, body: { action, ...extra } });
const complete = (id = "g1", user = "alice") => perks(user, "complete", { paymentId: id, txid: "tx-" + id, userWallet: ALICE });
const passes = async () => (await sql`SELECT token_id, wallet_pubkey FROM genesis_mints`);
const pending = async (user = "alice") => (await call("perks", { method: "GET", user, query: { due: "1" } })).body.pendingPass;
const longAgo = () => sql`UPDATE used_payments SET created_at = NOW() - INTERVAL '10 minutes'`;

test("a paid pass is issued once, however often it is asked for", async () => {
  buyPass();
  assert.equal((await perks("alice", "approve", { paymentId: "g1" })).status, 200);
  const first = await complete();
  assert.equal(first.status, 200);
  assert.equal((await complete()).body.tokenId, first.body.tokenId);
  assert.equal(pass.mints, 1);
  assert.equal((await passes()).length, 1);
  assert.equal(await pending(), false);
});

for (const [name, fault, fix] of [
  ["refused when sent", { send: "ERROR" }, { send: "PENDING" }],
  ["rejected by the network", { result: "FAILED" }, { result: "SUCCESS" }]
]) {
  test(`a pass ${name} can be finished later`, async () => {
    buyPass();
    Object.assign(pass, fault);
    assert.equal((await complete()).status, 502);
    assert.equal(await pending(), true);
    Object.assign(pass, fix);
    assert.equal((await perks("alice", "finish")).status, 200);
    assert.equal((await passes()).length, 1);
  });
}

test("an unanswered issue waits, then is tried again once it can no longer go through", async () => {
  buyPass();
  pass.result = "LOST";
  assert.equal((await complete()).status, 409);
  pass.result = "SUCCESS";
  assert.equal((await perks("alice", "finish")).status, 409);
  assert.equal(pass.mints, 0);
  await longAgo();
  assert.equal((await perks("alice", "finish")).status, 200);
  assert.equal(pass.mints, 1);
});

test("a pass confirmed late is recorded, not issued twice", async () => {
  buyPass();
  pass.result = "LOST";
  await complete();
  pass.txs.set(Buffer.from("pass1").toString("hex"), { status: "SUCCESS", returnValue: 7 });
  const r = await perks("alice", "finish");
  assert.equal(r.body.tokenId, 7);
  assert.equal(pass.built, 1);
});

test("a pass paid for just before the app closed is still delivered", async () => {
  buyPass();
  await perks("alice", "approve", { paymentId: "g1" });
  assert.equal(await pending(), false);
  payments.get("g1").status.transaction_verified = true;
  assert.equal(await pending(), true);
  assert.equal((await perks("alice", "finish")).status, 200);
  assert.equal((await passes())[0].wallet_pubkey, ALICE);
});

test("a pass stuck under the old claim can be finished", async () => {
  buyPass();
  Object.assign(payments.get("g1").status, { developer_completed: true, transaction_verified: true });
  await sql`INSERT INTO used_payments (payment_id, purpose, pi_username) VALUES ('g1', 'PASS', 'alice')`;
  assert.equal((await perks("alice", "finish")).status, 200);
});

test("nobody gets a pass with someone else's payment or a payment for something else", async () => {
  buyPass();
  await perks("alice", "approve", { paymentId: "g1" });
  assert.equal((await complete("g1", "mallory")).status, 400);
  assert.equal((await perks("mallory", "finish")).status, 404);
  addPayment("gold", "alice", 11.7, { type: "BUY_GOLD", cmx: 10 });
  assert.equal((await complete("gold")).status, 400);
  assert.equal(pass.built, 0);
});
