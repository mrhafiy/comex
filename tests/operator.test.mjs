// Ways the platform operator could lose money or gold, each one closed.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { call, sql, resetDb, addPayment, addDeposit, wallet } from "./harness.mjs";

beforeEach(async () => {
  process.env.PI_USD_RATE = "1";
  await resetDb();
});

const ALICE = wallet("A");
const team = (name, role) => sql`INSERT INTO shop_staff (pi_username, role, added_by) VALUES (${name}, ${role}, ${"boss"})`;
const pay = (action, id, user = "alice") => call("payment", { user, body: { action, paymentId: id, txid: "tx-" + id, userWallet: ALICE } });
const order = (body, user = "alice") => call("orders", { user, body });
const wafer = { type: "DIRECT_ORDER", item: "wafer1", qty: 1 };

test("reward points are given in small amounts and never to yourself", async () => {
  await team("sam", "STAFF");
  const award = (pi_username, bonus_cmx) => order({ action: "award_stamps", pi_username, bonus_cmx }, "sam");
  assert.equal((await award("alice", 1000000)).status, 400);
  assert.equal((await award("alice", "lots")).status, 400);
  assert.equal((await award("sam", 1)).status, 403);
  assert.equal((await award("alice", 1)).status, 200);
});

test("however many points someone has, one order takes off no more than the limit", async () => {
  await sql`INSERT INTO pioneer_profiles (pi_username, loyalty_cmx) VALUES (${"alice"}, ${100000})`;
  addPayment("l1", "alice", 0.5, { ...wafer, redeem_cmx: 100000 });
  assert.equal((await pay("approve", "l1")).status, 409);
});

test("a paid order says what was paid for, not what was typed", async () => {
  addPayment("w1", "alice", 129.05, wafer);
  await pay("complete", "w1");
  await order({ order_type: "BUY_GOLD", cmxgold_amount: 5000, item_label: "1 x 50g Bar", payment_id: "w1" });
  const [o] = await sql`SELECT item_label, cmxgold_amount FROM orders`;
  assert.match(o.item_label, /1g 999\.9 Gold Wafer \(Shop\)/);
  assert.equal(Number(o.cmxgold_amount), 100);
});

test("a gold sale shows the payout worked out by the server", async () => {
  const hash = "d".repeat(64);
  addDeposit(hash, ALICE, 100, "alice");
  await order({ order_type: "SELL_GOLD", cmxgold_amount: 100, item_label: "[Pay US$9999] bank", tx_hash: hash, wallet_address: ALICE });
  const [o] = await sql`SELECT item_label FROM orders`;
  assert.match(o.item_label, /^\[Payout US\$113\.00 = 113 π\] Pay US\$9999 bank$/);
});

test("only the owner approves a payment, and a finished order stays finished", async () => {
  await team("sam", "STAFF");
  await order({ order_type: "BUY_GOLD", cmxgold_amount: 100 });
  const [{ id }] = await sql`SELECT id FROM orders`;
  const move = (user, status) => call("orders", { method: "PATCH", user, body: { id, status } });
  assert.equal((await move("sam", "PENDING")).status, 403);
  assert.equal((await move("sam", "COMPLETED")).status, 409);
  assert.equal((await move("boss", "PENDING")).status, 200);
  assert.equal((await move("sam", "COMPLETED")).status, 200);
  assert.equal((await move("boss", "PENDING")).status, 409);
});

test("a manager can work the order desk", async () => {
  await team("mia", "MANAGER");
  await order({ order_type: "BUY_GOLD", cmxgold_amount: 100 });
  const r = await call("orders", { method: "GET", user: "mia" });
  assert.equal(r.body.role, "MANAGER");
  assert.equal(r.body.orders.length, 1);
});

test("Auto-Save is charged at the market value of the gold", async () => {
  process.env.PI_USD_RATE = "0.05";
  const plan = { type: "SUBSCRIPTION", serviceId: 663 };
  addPayment("s1", "alice", 1.2, plan);
  assert.equal((await pay("approve", "s1")).status, 409);
  addPayment("s2", "alice", 23.4, plan);
  assert.equal((await pay("approve", "s2")).status, 200);
});

test("nothing is sold when there is no trustworthy Pi price", async () => {
  delete process.env.PI_USD_RATE; // only one exchange answers in these tests
  addPayment("n1", "alice", 129.05, wafer);
  assert.equal((await pay("approve", "n1")).status, 503);
});

test("someone else's payment cannot be approved", async () => {
  addPayment("o1", "bob", 129.05, wafer);
  assert.equal((await pay("approve", "o1", "alice")).status, 400);
});

test("a manager cannot release an offer to themselves", async () => {
  await team("mia", "MANAGER");
  await sql`INSERT INTO p2p_listings (listing_code, seller_username, seller_wallet, cmxgold_amount, price_per_cmx_usd, payment_method, payment_details, status, buyer_username, buyer_wallet)
            VALUES (${"P2P-1"}, ${"alice"}, ${ALICE}, ${10}, ${1.2}, ${"BANK"}, ${"123"}, ${"PAID_PENDING_RELEASE"}, ${"mia"}, ${wallet("B")})`;
  const [{ id }] = await sql`SELECT id FROM p2p_listings`;
  const release = () => call("p2p", { method: "PATCH", user: "mia", body: { id, action: "RELEASE" } });
  assert.equal((await release()).status, 403);
  await sql`UPDATE p2p_listings SET buyer_username = ${"carl"}, status = ${"ESCROW_LOCKED"}`;
  assert.equal((await release()).status, 403);
});

test("a store pickup PIN cannot be guessed over and over", async () => {
  await sql`INSERT INTO vendors (slug, shop_name, owner_pi_uid, owner_pi_username, payout_wallet) VALUES (${"s"}, ${"Shop"}, ${"u"}, ${"vic"}, ${ALICE})`;
  const [{ id }] = await sql`SELECT id FROM vendors`;
  await sql`INSERT INTO vendor_members (vendor_id, pi_username, role, invited_by) VALUES (${id}, ${"vic"}, ${"VENDOR_OWNER"}, ${"vic"})`;
  await sql`INSERT INTO catalog_items (id, name, vendor_id) VALUES (${"v1"}, ${"Ring"}, ${id})`;
  await sql`INSERT INTO vendor_escrow_orders (order_code, vendor_id, item_id, buyer_pi_uid, buyer_pi_username, gross_pi, platform_fee_pi, vendor_net_pi, handover_pin_hash)
            VALUES (${"ESC-1"}, ${id}, ${"v1"}, ${"u2"}, ${"alice"}, ${10}, ${1}, ${9}, ${"x"})`;
  const guess = () => call("vendors", { user: "vic", body: { action: "verify_handover_pin", order_code: "ESC-1", pin: "000000" } });
  for (let i = 0; i < 5; i++) assert.equal((await guess()).status, 400);
  assert.equal((await guess()).status, 429);
});

test("delivery is only given when its fee was paid", async () => {
  const delivered = { ...wafer, courier: "courier-a" };
  addPayment("d0", "alice", 129.05, delivered);
  assert.equal((await pay("approve", "d0")).status, 409);
  addPayment("d1", "alice", 500, { ...wafer, courier: "nobody" });
  assert.notEqual((await pay("approve", "d1")).status, 200);

  addPayment("d2", "alice", 129.05, wafer);
  await pay("complete", "d2");
  await order({ order_type: "BUY_GOLD", cmxgold_amount: 100, payment_id: "d2", fulfillment_mode: "DELIVERY" });
  addPayment("d3", "alice", 200, delivered);
  await pay("complete", "d3");
  await order({ order_type: "BUY_GOLD", cmxgold_amount: 100, payment_id: "d3", fulfillment_mode: "COUNTER_PICKUP" });
  const rows = await sql`SELECT item_label, fulfillment_mode FROM orders ORDER BY id`;
  assert.deepEqual(rows.map((r) => r.fulfillment_mode), ["COUNTER_PICKUP", "DELIVERY"]);
  assert.match(rows[1].item_label, /Courier A/);
});
