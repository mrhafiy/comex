import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { call, sql, resetDb, addPayment, addDeposit, wallet } from "./harness.mjs";

beforeEach(resetDb);

const ALICE = wallet("A");
const BOB = wallet("B");
const DEPOSIT = "a".repeat(64);

async function store() {
  await sql`INSERT INTO vendors (slug, shop_name, owner_pi_uid, owner_pi_username, payout_wallet, commission_bps, status)
            VALUES ('kedai', 'Kedai Emas', 'uid-sam', 'sam', ${BOB}, 450, 'VERIFIED')`;
  await sql`INSERT INTO vendor_members (vendor_id, pi_username, role, invited_by) VALUES (1, 'sam', 'VENDOR_OWNER', 'sam')`;
  await sql`INSERT INTO catalog_items (id, vendor_id, name, cmx, grams, fee) VALUES ('ring1', 1, 'Ring', 100, 1, 20)`;
}
const vendors = (user, action, extra = {}) => call("vendors", { user, body: { action, vendor_id: 1, ...extra } });
const view = (user, mode, query = {}) => call("vendors", { method: "GET", user, query: { mode, ...query } });
const item = async () => (await sql`SELECT stock_state, is_active, badge FROM catalog_items WHERE id = 'ring1'`)[0];

async function buyRing() {
  addPayment("s1", "alice", 20, { type: "REDEEM_CMX", item: "ring1", qty: 1 });
  addDeposit(DEPOSIT, ALICE, 100, "alice");
  await call("payment", { user: "alice", body: { action: "complete", paymentId: "s1", txid: "tx-s1", userWallet: ALICE } });
  return call("orders", { user: "alice", body: { order_type: "PHYSICAL_CLAIM", cmxgold_amount: 100, item_label: "Ring", payment_id: "s1", wallet_address: ALICE, deposit_tx_hash: DEPOSIT } });
}

test("a store piece is reserved in the same step as the order, once", async () => {
  await store();
  const order = await buyRing();
  assert.match(order.body.store_order.handover_pin, /^\d{6}$/);
  const again = await vendors("alice", "create_escrow_order", { item_id: "ring1", payment_id: "s1" });
  assert.equal(again.body.order_code, order.body.store_order.order_code);
  assert.equal((await sql`SELECT 1 AS n FROM vendor_escrow_orders`).length, 1);
  assert.equal((await item()).stock_state, "SOLD_PENDING_HANDOVER");
});

test("a store piece cannot be bought twice over", async () => {
  await store();
  addPayment("s2", "alice", 40, { type: "REDEEM_CMX", item: "ring1", qty: 2 });
  assert.equal((await call("payment", { user: "alice", body: { action: "approve", paymentId: "s2" } })).status, 400);
});

test("only the buyer can get a new pickup PIN, and it works", async () => {
  await store();
  const code = (await buyRing()).body.store_order.order_code;
  assert.equal((await vendors("mallory", "new_pin", { order_code: code })).status, 404);
  const pin = (await vendors("alice", "new_pin", { order_code: code })).body.handover_pin;
  assert.equal((await vendors("sam", "verify_handover_pin", { order_code: code, pin })).status, 200);
});

test("a removed staff member loses access and the owner cannot be replaced", async () => {
  await store();
  const code = (await buyRing()).body.store_order.order_code;
  await vendors("sam", "invite_staff", { pi_username: "Tina", role: "COUNTER_STAFF" });
  await vendors("sam", "invite_staff", { pi_username: "tina", role: "BRANCH_MANAGER" });
  assert.equal((await sql`SELECT 1 AS n FROM vendor_members`).length, 2);
  assert.equal((await vendors("sam", "invite_staff", { pi_username: "SAM", role: "COUNTER_STAFF" })).status, 400);
  assert.equal((await vendors("tina", "remove_staff", { pi_username: "sam" })).status, 403);
  assert.equal((await vendors("sam", "remove_staff", { pi_username: "TINA" })).status, 200);
  assert.equal((await vendors("tina", "verify_handover_pin", { order_code: code, pin: "000000" })).status, 403);
});

test("a store cannot approve its own piece or put a sold one back on sale", async () => {
  await store();
  await sql`UPDATE catalog_items SET stock_state = 'WAITING_ISSUER', is_active = FALSE`;
  assert.equal((await vendors("sam", "set_stock_state", { item_id: "ring1", stock_state: "DRAFT" })).status, 403);
  assert.equal((await vendors("boss", "set_stock_state", { item_id: "ring1", stock_state: "IN_STOCK" })).status, 200);
  assert.deepEqual(await item(), { stock_state: "IN_STOCK", is_active: true, badge: "COMEX APPROVED" });
  await buyRing();
  assert.equal((await vendors("sam", "set_stock_state", { item_id: "ring1", stock_state: "IN_STOCK" })).status, 409);
});

test("a store sees its own orders and nobody else does", async () => {
  await store();
  await buyRing();
  const mine = await view("sam", "store", { vendor_id: "1" });
  assert.equal(mine.body.orders.length, 1);
  assert.equal(mine.body.orders[0].item_name, "Ring");
  assert.equal((await view("mallory", "store", { vendor_id: "1" })).status, 403);
});

test("a dispute ends in a refund that is owed until it is recorded", async () => {
  await store();
  const code = (await buyRing()).body.store_order.order_code;
  await vendors("alice", "open_dispute", { order_code: code, notes: "seal broken" });
  assert.equal((await vendors("boss", "resolve_dispute", { dispute_id: 1, verdict: "KEEP_IT" })).status, 400);
  assert.equal((await vendors("sam", "resolve_dispute", { dispute_id: 1, verdict: "RELEASE_VENDOR" })).status, 403);
  assert.equal((await vendors("boss", "resolve_dispute", { dispute_id: 1, verdict: "REFUND_BUYER" })).status, 200);
  const [owed] = (await view("boss", "admin_queue")).body.owed;
  assert.equal(owed.escrow_status, "REFUNDED");
  assert.equal((await vendors("sam", "record_payout", { order_id: owed.id, reference: "abc123def" })).status, 403);
  assert.equal((await vendors("boss", "record_payout", { order_id: owed.id, reference: "abc123def" })).status, 200);
  assert.equal((await vendors("boss", "record_payout", { order_id: owed.id, reference: "abc123def" })).status, 409);
  assert.equal((await view("boss", "admin_queue")).body.owed.length, 0);
});

test("pausing a store takes its pieces off sale", async () => {
  await store();
  assert.equal((await vendors("boss", "approve_vendor", { status: "ANYTHING" })).status, 400);
  await vendors("boss", "approve_vendor", { status: "SUSPENDED" });
  assert.equal((await item()).is_active, false);
  await vendors("boss", "approve_vendor", { status: "VERIFIED" });
  assert.equal((await item()).is_active, true);
});

test("one store application is checked at a time", async () => {
  const apply = () => call("vendors", { user: "newbie", body: { action: "apply_vendor", shop_name: "Kedai", payout_wallet: BOB, ssm_reg: "REG-1" } });
  assert.equal((await apply()).status, 200);
  assert.equal((await apply()).status, 409);
  const [waiting] = (await view("boss", "admin_queue")).body.pendingVendors;
  assert.equal(waiting.registration_no, "REG-1");
  assert.equal(waiting.ssm_reg_encrypted, undefined);
});

const team = (user, body) => call("staff", { user, body });
const member = async () => (await sql`SELECT salary_pi, profit_share_pct FROM shop_staff WHERE LOWER(pi_username) = 'bob'`);

test("a manager saving a team member keeps their pay and cannot see it", async () => {
  await sql`INSERT INTO shop_staff (pi_username, role, added_by) VALUES ('mia', 'MANAGER', 'boss')`;
  await team("boss", { pi_username: "Bob", role: "STAFF", salary_pi: 10, profit_share_pct: 5 });
  await team("mia", { pi_username: "bob", role: "STAFF", salary_pi: 999 });
  const rows = await member();
  assert.equal(rows.length, 1);
  assert.deepEqual([Number(rows[0].salary_pi), Number(rows[0].profit_share_pct)], [10, 5]);
  const seen = (await call("staff", { method: "GET", user: "mia" })).body.staff;
  assert.ok(seen.every((s) => s.salary_pi === undefined && s.total_paid_pi === undefined));
});

test("removing someone removes every spelling of their name", async () => {
  await sql`INSERT INTO shop_staff (pi_username, role, added_by) VALUES ('Bob', 'STAFF', 'boss'), ('bob', 'STAFF', 'boss')`;
  const [first] = await sql`SELECT id FROM shop_staff ORDER BY id LIMIT 1`;
  await call("staff", { method: "DELETE", user: "boss", body: { id: first.id } });
  assert.equal((await member()).length, 0);
});
