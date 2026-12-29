import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { call, sql, sent, payments, resetDb, addPayment, addDeposit, wallet } from "./harness.mjs";

beforeEach(resetDb);

const ALICE = wallet("A");
const BOB = wallet("B");
const MALLORY = wallet("M");
const DEPOSIT = "a".repeat(64);

const buy = (id, user = "alice", cmx = 10, pi = 11.7) => addPayment(id, user, pi, { type: "BUY_GOLD", cmx });

const complete = (paymentId, user, userWallet, extra = {}) =>
  call("payment", { user, body: { action: "complete", paymentId, txid: "tx-" + paymentId, userWallet, ...extra } });

async function storeWithItem() {
  await sql`INSERT INTO vendors (slug, shop_name, owner_pi_uid, owner_pi_username, payout_wallet, commission_bps, status)
            VALUES ('kedai', 'Kedai Emas', 'uid-sam', 'sam', ${BOB}, 450, 'VERIFIED')`;
  await sql`INSERT INTO vendor_members (vendor_id, pi_username, role, invited_by) VALUES (1, 'sam', 'VENDOR_OWNER', 'sam')`;
  await sql`INSERT INTO catalog_items (id, vendor_id, name, cmx, grams, fee) VALUES ('ring1', 1, 'Ring', 100, 1, 20)`;
}

async function listing() {
  addDeposit(DEPOSIT, ALICE, 20, "alice");
  return call("p2p", {
    user: "alice",
    body: { cmxgold_amount: 20, price_per_cmx_pi: 1.2, seller_wallet: ALICE, deposit_tx_hash: DEPOSIT }
  });
}
const p2pAction = (user, action, extra = {}) => call("p2p", { method: "PATCH", user, body: { id: 1, action, ...extra } });

// ---------------------------------------------------------------- buying gold
test("a made-up payment gets no gold", async () => {
  await complete("nothing", null, MALLORY, { mintAmount: 100 });
  assert.equal(sent.length, 0);
});

test("a real purchase sends exactly the gold paid for", async () => {
  buy("p1");
  assert.equal((await call("payment", { user: "alice", body: { action: "approve", paymentId: "p1" } })).status, 200);
  await complete("p1", "alice", ALICE, { mintAmount: 10 });
  assert.deepEqual(sent, [{ to: ALICE, amount: 10 }]);
});

test("one payment cannot be cashed twice", async () => {
  buy("p1");
  await complete("p1", "alice", ALICE, { mintAmount: 10 });
  await complete("p1", "alice", ALICE, { mintAmount: 10 });
  assert.equal(sent.length, 1);
});

test("asking for more gold than was paid for does not work", async () => {
  buy("p1", "alice", 1, 1.17);
  await complete("p1", "alice", ALICE, { mintAmount: 100 });
  assert.ok(sent.every((s) => s.amount <= 1));
});

test("an underpaid purchase is refused before the customer is charged", async () => {
  buy("p1", "alice", 100, 0.01);
  const r = await call("payment", { user: "alice", body: { action: "approve", paymentId: "p1", mintAmount: 100 } });
  assert.ok(r.status >= 400);
  assert.equal(payments.get("p1").status.developer_approved, false);
});

test("someone else's payment cannot be redirected", async () => {
  buy("p1");
  await complete("p1", "mallory", MALLORY, { mintAmount: 10 });
  assert.equal(sent.length, 0);
});

test("an unfinished payment can still be closed before sign-in, with no gold sent", async () => {
  buy("p1");
  const r = await call("payment", { body: { action: "complete", paymentId: "p1", txid: "tx-p1" } });
  assert.equal(r.status, 200);
  assert.equal(sent.length, 0);
});

// ---------------------------------------------------------------- orders
test("an unpaid purchase record earns no gold or loyalty", async () => {
  await call("orders", { user: "mallory", body: { order_type: "BUY_GOLD", cmxgold_amount: 100000, item_label: "x", tx_hash: "fake" } });
  const [p] = await sql`SELECT total_grams, loyalty_cmx FROM pioneer_profiles WHERE pi_username = 'mallory'`;
  assert.equal(Number(p.total_grams), 0);
  assert.equal(Number(p.loyalty_cmx), 0);
});

test("a paid purchase is recorded and credited once", async () => {
  buy("p1");
  await complete("p1", "alice", ALICE);
  const body = { order_type: "BUY_GOLD", cmxgold_amount: 10, item_label: "0.1g", payment_id: "p1", tx_hash: "h" };
  await call("orders", { user: "alice", body });
  await call("orders", { user: "alice", body });
  const [p] = await sql`SELECT total_grams, total_orders FROM pioneer_profiles WHERE pi_username = 'alice'`;
  assert.equal(Number(p.total_grams), 0.1);
  assert.equal(Number(p.total_orders), 1);
});

test("a paid boutique piece is recorded as a normal order", async () => {
  addPayment("s1", "alice", 12, { type: "REDEEM_CMX", item: "wafer1", qty: 1 });
  addDeposit(DEPOSIT, ALICE, 100, "alice");
  await complete("s1", "alice", ALICE);
  const r = await call("orders", { user: "alice", body: { order_type: "PHYSICAL_CLAIM", cmxgold_amount: 100, item_label: "Wafer", payment_id: "s1", wallet_address: ALICE, deposit_tx_hash: DEPOSIT } });
  assert.equal(r.status, 200);
  const [o] = await sql`SELECT status, order_type, cmxgold_amount FROM orders`;
  assert.deepEqual([o.status, o.order_type, Number(o.cmxgold_amount)], ["PENDING", "PHYSICAL_CLAIM", 100]);
});

// ---------------------------------------------------------------- stores
test("a store piece cannot be reserved without paying", async () => {
  await storeWithItem();
  const r = await call("vendors", { user: "mallory", body: { action: "create_escrow_order", item_id: "ring1", gross_pi: 20, payment_txid: "fake" } });
  assert.ok(r.status >= 400);
  const [item] = await sql`SELECT stock_state FROM catalog_items WHERE id = 'ring1'`;
  assert.equal(item.stock_state, "IN_STOCK");
});

test("a paid store piece is reserved with a pickup PIN, priced from the real payment", async () => {
  await storeWithItem();
  addPayment("s1", "alice", 20, { type: "REDEEM_CMX", item: "ring1", qty: 1 });
  addDeposit(DEPOSIT, ALICE, 100, "alice");
  await complete("s1", "alice", ALICE);
  await call("orders", { user: "alice", body: { order_type: "PHYSICAL_CLAIM", cmxgold_amount: 100, item_label: "Ring", payment_id: "s1", wallet_address: ALICE, deposit_tx_hash: DEPOSIT } });
  const r = await call("vendors", { user: "alice", body: { action: "create_escrow_order", item_id: "ring1", gross_pi: 999999, payment_id: "s1" } });
  assert.match(r.body.handover_pin, /^\d{6}$/);
  const [o] = await sql`SELECT gross_pi FROM vendor_escrow_orders`;
  assert.equal(Number(o.gross_pi), 20);
});

test("the courier fee is not counted in the store's share", async () => {
  await storeWithItem();
  addPayment("s1", "alice", 40, { type: "REDEEM_CMX", item: "ring1", qty: 1, courier: "courier-a" });
  addDeposit(DEPOSIT, ALICE, 100, "alice");
  await complete("s1", "alice", ALICE);
  await call("orders", { user: "alice", body: { order_type: "PHYSICAL_CLAIM", cmxgold_amount: 100, payment_id: "s1", wallet_address: ALICE, deposit_tx_hash: DEPOSIT } });
  const r = await call("vendors", { user: "alice", body: { action: "create_escrow_order", item_id: "ring1", payment_id: "s1", fulfillment_mode: "COUNTER_PICKUP" } });
  assert.equal(r.status, 200);
  const [o] = await sql`SELECT gross_pi, fulfillment_mode FROM vendor_escrow_orders`;
  assert.equal(o.fulfillment_mode, "DELIVERY");
  assert.ok(Number(o.gross_pi) > 30 && Number(o.gross_pi) < 35, String(o.gross_pi));
});

test("a store owner cannot lower their fee without paying", async () => {
  await storeWithItem();
  await call("vendors", { user: "sam", body: { action: "upgrade_plan", vendor_id: 1, plan_service_id: 665, tx_ref: "SUB_VENDOR_665" } });
  const [v] = await sql`SELECT commission_bps FROM vendors WHERE id = 1`;
  assert.equal(v.commission_bps, 450);
});

test("a paid store plan lowers the fee", async () => {
  await storeWithItem();
  addPayment("v1", "sam", 12, { type: "VENDOR_PLAN", serviceId: 665, vendor_id: 1 });
  await complete("v1", "sam", BOB);
  await call("vendors", { user: "sam", body: { action: "upgrade_plan", vendor_id: 1, plan_service_id: 665, payment_id: "v1" } });
  const [v] = await sql`SELECT commission_bps FROM vendors WHERE id = 1`;
  assert.equal(v.commission_bps, 150);
});

test("an underpaid store purchase is recorded for checking, not reserved", async () => {
  await storeWithItem();
  addPayment("s1", "alice", 0.5, { type: "REDEEM_CMX", item: "ring1", qty: 1 });
  await complete("s1", "alice", ALICE);
  const order = await call("orders", { user: "alice", body: { order_type: "PHYSICAL_CLAIM", cmxgold_amount: 100, item_label: "Ring", payment_id: "s1" } });
  assert.equal(order.body.status, "held");
  const r = await call("vendors", { user: "alice", body: { action: "create_escrow_order", item_id: "ring1", payment_id: "s1" } });
  assert.ok(r.status >= 400);
});

test("a new store cannot pick a cheaper fee for free", async () => {
  await call("vendors", { user: "sam", body: { action: "apply_vendor", shop_name: "Kedai", payout_wallet: BOB, plan_service_id: 665 } });
  const [v] = await sql`SELECT commission_bps FROM vendors`;
  assert.equal(v.commission_bps, 450);
});

test("loyalty discount is limited to what the customer really has", async () => {
  await sql`INSERT INTO pioneer_profiles (pi_username, loyalty_cmx) VALUES ('alice', 1)`;
  addPayment("s1", "alice", 0.5, { type: "REDEEM_CMX", item: "wafer1", qty: 1, redeem_cmx: 100000 });
  const r = await call("payment", { user: "alice", body: { action: "approve", paymentId: "s1" } });
  assert.equal(r.status, 409);
});

// ---------------------------------------------------------------- P2P
test("an offer with no gold held cannot be posted", async () => {
  const r = await call("p2p", { user: "mallory", body: { cmxgold_amount: 1000, price_per_cmx_pi: 1, seller_wallet: MALLORY } });
  assert.ok(r.status >= 400);
});

test("another person's deposit cannot be claimed from a different wallet", async () => {
  addDeposit(DEPOSIT, ALICE, 20, "alice");
  const r = await call("p2p", { user: "mallory", body: { cmxgold_amount: 20, price_per_cmx_pi: 1, seller_wallet: MALLORY, deposit_tx_hash: DEPOSIT } });
  assert.ok(r.status >= 400);
});

test("a normal trade releases 99% to the buyer, once", async () => {
  assert.equal((await listing()).status, 200);
  await p2pAction("bob", "LOCK_BUY", { buyer_wallet: BOB });
  await p2pAction("bob", "MARK_PAID", { payment_ref: "r1" });
  await p2pAction("alice", "RELEASE");
  await p2pAction("alice", "RELEASE");
  assert.deepEqual(sent, [{ to: BOB, amount: 19.8 }]);
});

test("two releases at the same moment pay only once", async () => {
  await listing();
  await p2pAction("bob", "LOCK_BUY", { buyer_wallet: BOB });
  await Promise.all([p2pAction("alice", "RELEASE"), p2pAction("alice", "RELEASE")]);
  assert.equal(sent.length, 1);
});

test("an offer nobody has taken cannot be released", async () => {
  await listing();
  await sql`UPDATE p2p_listings SET buyer_wallet = ${BOB}`;
  await p2pAction("alice", "RELEASE");
  assert.equal(sent.length, 0);
});

test("a buyer without a wallet cannot take an offer", async () => {
  await listing();
  const r = await p2pAction("bob", "LOCK_BUY", { buyer_wallet: "PI_VERIFIED_WALLET" });
  assert.ok(r.status >= 400);
});

test("an old bank offer's account details are only shown to the people in the trade", async () => {
  await sql`INSERT INTO p2p_listings (listing_code, seller_username, seller_wallet, cmxgold_amount, price_per_cmx_usd, payment_method, payment_details)
            VALUES ('P2P-OLD', 'alice', ${ALICE}, 10, 1, 'Bank', 'MAYBANK 1234')`;
  const anonymous = await call("p2p", { method: "GET" });
  assert.ok(!JSON.stringify(anonymous.body).includes("MAYBANK"));
  const seller = await call("p2p", { method: "GET", user: "alice" });
  assert.ok(JSON.stringify(seller.body).includes("MAYBANK"));
});

const offer = (user, userWallet, amount = 20) =>
  call("p2p", { user, body: { cmxgold_amount: amount, price_per_cmx_pi: 1, seller_wallet: userWallet, deposit_tx_hash: DEPOSIT } });
const sellBack = (user, userWallet, tx = DEPOSIT) =>
  call("orders", { user, body: { order_type: "SELL_GOLD", cmxgold_amount: 20, item_label: "Buyback", wallet_address: userWallet, tx_hash: tx } });
const listingStatus = async () => (await sql`SELECT status FROM p2p_listings`)[0].status;

test("someone who copies your wallet address still cannot claim your deposit", async () => {
  addDeposit(DEPOSIT, ALICE, 20, "alice");
  assert.equal((await offer("mallory", ALICE)).status, 400);
  assert.equal((await sellBack("mallory", ALICE)).body.status, "held");
});

test("an offer must match the amount actually sent", async () => {
  addDeposit(DEPOSIT, ALICE, 20, "alice");
  assert.equal((await offer("alice", ALICE, 5)).status, 400);
});

test("one deposit cannot back both a sell-back and an offer", async () => {
  addDeposit(DEPOSIT, ALICE, 20, "alice");
  assert.equal((await sellBack("alice", ALICE)).body.status, "created");
  assert.equal((await offer("alice", ALICE)).status, 400);
});

test("a sell-back with no gold received waits for a staff check", async () => {
  const r = await sellBack("mallory", MALLORY, "BUYBACK_PENDING");
  assert.equal(r.body.status, "held");
  const [o] = await sql`SELECT status FROM orders`;
  assert.equal(o.status, "AWAITING_PAYMENT_CHECK");
});

test("an unconfirmed order cannot be collected at the counter", async () => {
  await call("orders", { user: "mallory", body: { order_type: "PHYSICAL_CLAIM", cmxgold_amount: 500, item_label: "x" } });
  const [o] = await sql`SELECT order_code FROM orders`;
  const r = await call("orders", { user: "boss", body: { action: "fulfill_order", order_code: o.order_code } });
  assert.equal(r.status, 409);
});

test("cancelling an offer returns the gold to the seller, once", async () => {
  await listing();
  await Promise.all([p2pAction("alice", "CANCEL"), p2pAction("alice", "CANCEL")]);
  assert.deepEqual(sent, [{ to: ALICE, amount: 20 }]);
  assert.equal(await listingStatus(), "CANCELLED");
});

test("an old offer with a made-up reference never moves gold", async () => {
  await sql`INSERT INTO p2p_listings (listing_code, seller_username, seller_wallet, cmxgold_amount, price_per_cmx_usd, payment_method, payment_details, deposit_tx_hash)
            VALUES ('P2P-OLD', 'alice', ${MALLORY}, 500, 1, 'Bank', 'x', ${"f".repeat(64)})`;
  assert.ok((await p2pAction("bob", "LOCK_BUY", { buyer_wallet: BOB })).status >= 400);
  await sql`UPDATE p2p_listings SET status = 'ESCROW_LOCKED', buyer_wallet = ${BOB}`;
  await p2pAction("alice", "RELEASE");
  await p2pAction("boss", "CANCEL");
  assert.equal(sent.length, 0);
  assert.equal(await listingStatus(), "CANCELLED");
});

// ---------------------------------------------------------------- admin and profile
test("a manager cannot demote an accountant", async () => {
  await sql`INSERT INTO shop_staff (pi_username, role, added_by) VALUES ('mia', 'MANAGER', 'boss'), ('acc', 'ACCOUNTANT', 'boss')`;
  const r = await call("staff", { user: "mia", body: { pi_username: "acc", role: "STAFF" } });
  assert.equal(r.status, 403);
});

test("typing the owner's username does not let you add gold bars", async () => {
  await call("vault", { headers: { "x-pi-user": "boss" }, body: { bar_code: "B9", serial_number: "S9", refinery: "R", grams: 500, vault_location: "KL" } });
  assert.equal((await sql`SELECT 1 AS n FROM vault_bars`).length, 0);
});

test("the signed-in owner can add gold bars", async () => {
  const r = await call("vault", { user: "boss", body: { bar_code: "B9", serial_number: "S9", refinery: "R", grams: 500, vault_location: "KL" } });
  assert.equal(r.status, 200);
  assert.equal((await sql`SELECT 1 AS n FROM vault_bars`).length, 1);
});

test("signing in keeps saved delivery details", async () => {
  await call("customers", { method: "PUT", user: "alice", body: { full_name: "Alice", phone: "012", shipping_address: "KL", wallet_pubkey: "" } });
  await call("customers", { method: "PUT", user: "alice", body: { wallet_pubkey: ALICE } });
  const [p] = await sql`SELECT full_name, phone, shipping_address, wallet_pubkey FROM pioneer_profiles WHERE pi_username = 'alice'`;
  assert.deepEqual(p, { full_name: "Alice", phone: "012", shipping_address: "KL", wallet_pubkey: ALICE });
});

test("a signed-in customer is not turned away from the Genesis pass", async () => {
  addPayment("g1", "alice", 3.14, { type: "GENESIS_314K_MINT" });
  const r = await call("perks", { user: "alice", body: { action: "approve", paymentId: "g1" } });
  assert.equal(r.status, 200);
});

test("a partner-store piece is not released for gold that never arrived", async () => {
  await storeWithItem();
  addPayment("s9", "alice", 20, { type: "REDEEM_CMX", item: "ring1", qty: 1 });
  await complete("s9", "alice", ALICE);
  await call("orders", { user: "alice", body: { order_type: "PHYSICAL_CLAIM", cmxgold_amount: 100, item_label: "Ring", payment_id: "s9" } });
  const r = await call("vendors", { user: "alice", body: { action: "create_escrow_order", item_id: "ring1", payment_id: "s9" } });
  assert.ok(r.status >= 400);
  assert.equal((await sql`SELECT 1 AS n FROM vendor_escrow_orders`).length, 0);
});
