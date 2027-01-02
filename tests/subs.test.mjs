import test, { beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { resetDb, call, sql, sent, subs, wallet } from "./harness.mjs";

const require = createRequire(import.meta.url);
const { paidPeriods } = require("../api/_lib/subs.js");
const {
  encodeSubIntentKey,
  parseSubIntentKey,
  encodeSubAtPurpose,
  parseSubAtPurpose
} = require("../shared/subs-config.js");

const MERCHANT = wallet("M");
const ALICE = wallet("A");
const MONTH = 2629746;

const service = (merchant = MERCHANT) => ({ merchant, is_active: true, price: 12_000_000n, period_secs: MONTH });
const subscription = (id, months = 1, extra = {}) => {
  const created = Math.floor(Date.now() / 1000);
  return {
    sub_id: id,
    subscriber: ALICE,
    service_id: 663,
    price: 12_000_000n,
    period_secs: MONTH,
    trial_end_ts: 0,
    auto_renew: true,
    created_at: created,
    service_end_ts: created + months * MONTH,
    next_charge_ts: created + months * MONTH,
    ...extra
  };
};
const pay = (user, action, body = {}) => call("payment", { user, body: { action, ...body } });
const saved = () => sql`SELECT pi_username, cmxgold_amount, status FROM orders ORDER BY id`;

const ORIGINAL_ENV = {
  PI_SUB_MERCHANT: process.env.PI_SUB_MERCHANT,
  PI_SUB_STORE_IDS: process.env.PI_SUB_STORE_IDS
};

function restoreEnv() {
  for (const [key, val] of Object.entries(ORIGINAL_ENV)) {
    if (val === undefined) delete process.env[key];
    else process.env[key] = val;
  }
}

beforeEach(() => {
  resetDb();
  process.env.PI_SUB_MERCHANT = MERCHANT;
  delete process.env.PI_SUB_STORE_IDS;
  subs.services[663] = service();
});

afterEach(() => {
  restoreEnv();
});

test("plans are offered only when they pay the owner's wallet", async () => {
  let r = await pay("alice", "subs");
  assert.deepEqual(
    r.body.offers.map((o) => [o.planId, o.pricePi]),
    [[663, 1.2]]
  );
  subs.services[663] = service(wallet("X"));
  r = await pay("alice", "subs");
  assert.deepEqual(r.body.offers, []);
});

test("plans show before sign-in, and a wrong wallet setting hides them", async () => {
  let r = await call("payment", { body: { action: "subs" } });
  assert.equal(r.status, 200);
  assert.deepEqual(
    r.body.offers.map((o) => o.planId),
    [663]
  );
  process.env.PI_SUB_MERCHANT = "x".repeat(64);
  r = await call("payment", { body: { action: "subs" } });
  assert.deepEqual(r.body.offers, []);
});

test("subscribing again after a plan ends still adds gold", async () => {
  await pay("alice", "sub_start", { serviceId: 663, wallet: ALICE });
  const first = subscription(1);
  subs.list = [first];
  await pay("alice", "subs");
  const later = first.created_at + 30;
  subs.list = [subscription(1, 1, { created_at: later, service_end_ts: later + MONTH, next_charge_ts: later + MONTH })];
  await pay("alice", "subs");
  await pay("alice", "subs");
  assert.equal((await saved()).length, 2);
});

test("a payment counted before the key changed is not paid again", async () => {
  await pay("alice", "sub_start", { serviceId: 663, wallet: ALICE });
  const s = subscription(1);
  subs.list = [s];
  await sql`INSERT INTO used_payments (payment_id, purpose, pi_username, verified) VALUES (${"sub:CCUF75B6:1:1"}, ${"SUB_PERIOD"}, ${"alice"}, ${true})`;
  await pay("alice", "subs");
  assert.equal((await saved()).length, 0);
});

test("a failed gold delivery is flagged once and never sent again", async () => {
  await sql`ALTER TABLE orders DROP COLUMN review_reason`;
  await pay("alice", "sub_start", { serviceId: 663, wallet: ALICE });
  subs.list = [subscription(1)];
  sent.push = () => {
    throw new Error("send failed");
  };
  try {
    await pay("alice", "subs");
  } finally {
    delete sent.push;
  }
  await pay("alice", "subs");
  assert.equal(sent.length, 0);
  const rows = await sql`SELECT status, item_label FROM orders`;
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, "AWAITING_PAYMENT_CHECK");
  assert.match(rows[0].item_label, /^\[Check wallet first\]/);
});

test("each paid month adds gold once", async () => {
  await pay("alice", "sub_start", { serviceId: 663, wallet: ALICE });
  subs.list = [subscription(1)];
  await pay("alice", "subs");
  await pay("alice", "subs");
  assert.equal((await saved()).length, 1);
  assert.equal(sent.length, 1);

  // The owner collects the second month.
  subs.list = [
    {
      ...subs.list[0],
      service_end_ts: subs.list[0].service_end_ts + MONTH,
      next_charge_ts: subs.list[0].next_charge_ts + MONTH
    }
  ];
  const r = await pay("boss", "sub_collect");
  assert.equal(r.body.added, 1);
  const rows = await saved();
  assert.equal(rows.length, 2);
  assert.equal(rows[1].pi_username, "alice");
  assert.ok(Number(rows[1].cmxgold_amount) > 0);
});

test("nobody can take a plan they didn't start", async () => {
  subs.list = [subscription(1)];
  const r = await pay("mallory", "subs");
  assert.deepEqual(r.body.mine, []);
  await pay("boss", "sub_collect");
  assert.equal((await saved()).length, 0);
});

test("a request made after the plan started can't claim it", async () => {
  subs.list = [subscription(1, 1, { created_at: Math.floor(Date.now() / 1000) - 600 })];
  await pay("mallory", "sub_start", { serviceId: 663, wallet: ALICE });
  await pay("mallory", "subs");
  assert.equal((await saved()).length, 0);
});

test("two accounts asking for one wallet gives it to neither", async () => {
  await pay("alice", "sub_start", { serviceId: 663, wallet: ALICE });
  await pay("mallory", "sub_start", { serviceId: 663, wallet: ALICE });
  subs.list = [subscription(1)];
  const r = await pay("mallory", "subs");
  assert.equal(r.body.waiting, true);
  assert.equal((await saved()).length, 0);
});

test("only the owner can collect renewals", async () => {
  const r = await pay("alice", "sub_collect");
  assert.equal(r.status, 403);
  assert.equal(r.body.code, "FORBIDDEN");
});

test("unknown subscription actions return 400 instead of falling through", async () => {
  const r = await pay("boss", "sub_settle");
  assert.equal(r.status, 400);
  assert.equal(r.body.code, "INVALID_ACTION");
  assert.equal(r.body.retryable, false);
});

test("non-owner cannot start a store plan", async () => {
  await sql`INSERT INTO vendors (slug, shop_name, vendor_type, owner_pi_uid, owner_pi_username, payout_wallet, commission_bps, status) VALUES ('kedai', 'Kedai', 'JEWELLER', 'uid-sam', 'sam', ${ALICE}, 450, 'VERIFIED')`;
  await sql`INSERT INTO vendor_members (vendor_id, pi_uid, pi_username, role, invited_by) VALUES (1, 'uid-sam', 'sam', 'VENDOR_OWNER', 'sam')`;
  process.env.PI_SUB_STORE_IDS = "0,0,900";
  subs.services[900] = service();

  const r = await pay("mallory", "sub_start", { serviceId: 900, wallet: ALICE, vendor_id: 1 });
  assert.equal(r.status, 403);
  assert.equal(r.body.code, "FORBIDDEN");
});

test("a store plan lowers the fee while it runs, then ends", async () => {
  await sql`INSERT INTO vendors (slug, shop_name, vendor_type, owner_pi_uid, owner_pi_username, payout_wallet, commission_bps, status) VALUES ('kedai', 'Kedai', 'JEWELLER', 'uid-sam', 'sam', ${ALICE}, 450, 'VERIFIED')`;
  await sql`INSERT INTO vendor_members (vendor_id, pi_uid, pi_username, role, invited_by) VALUES (1, 'uid-sam', 'sam', 'VENDOR_OWNER', 'sam')`;
  process.env.PI_SUB_STORE_IDS = "0,0,900";
  subs.services[900] = service();
  await pay("sam", "sub_start", { serviceId: 900, wallet: ALICE, vendor_id: 1 });
  subs.list = [subscription(5, 1, { service_id: 900 })];
  await pay("sam", "subs");
  let [v] = await sql`SELECT commission_bps FROM vendors`;
  assert.equal(v.commission_bps, 150);

  await sql`UPDATE vendors SET plan_until = NOW() - INTERVAL '1 day'`;
  await call("vendors", { method: "GET", query: { mode: "directory" } });
  [v] = await sql`SELECT commission_bps FROM vendors`;
  assert.equal(v.commission_bps, 450);
});

test("paidPeriods handles zero period, trials, and the 200-period cap", () => {
  assert.equal(paidPeriods({ period_secs: 0, created_at: 0, service_end_ts: 1000, next_charge_ts: 1000 }), 0);
  assert.equal(
    paidPeriods({ period_secs: 100, trial_end_ts: 500, created_at: 0, service_end_ts: 800, next_charge_ts: 800 }),
    3
  );
  assert.equal(
    paidPeriods({ period_secs: 10, created_at: 0, service_end_ts: 10000, next_charge_ts: 10000 }),
    200
  );
});

test("key codecs round-trip uids safely including colons", () => {
  const intent = encodeSubIntentKey(ALICE, 663, "uid:with:colons", 7, "TAG12345");
  assert.deepEqual(parseSubIntentKey(intent), {
    tag: "TAG12345",
    wallet: ALICE,
    serviceId: 663,
    uid: "uid:with:colons",
    vendorId: 7
  });

  const meta = encodeSubAtPurpose(900, 3, "uid:abc", ALICE);
  assert.deepEqual(parseSubAtPurpose(meta), {
    serviceId: 900,
    vendorId: 3,
    uid: "uid:abc",
    wallet: ALICE
  });
});
