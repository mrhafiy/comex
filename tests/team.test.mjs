// Team payments are records only, and team actions leave a trail.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { call, sql, resetDb } from "./harness.mjs";

beforeEach(resetDb);

const log = async () => (await sql`SELECT actor_pi_username, action, target_ref FROM staff_audit_logs WHERE vendor_id = 0 ORDER BY id`);

test("a team payment is recorded without claiming Pi was sent", async () => {
  await call("staff", { user: "boss", body: { pi_username: "mia", role: "STAFF" } });
  const [member] = await sql`SELECT id FROM shop_staff WHERE pi_username = ${"mia"}`;
  // The test double refuses any request to create a Pi payment, so none may be made.
  const r = await call("staff", { user: "boss", body: { action: "PAY_PI", staff_id: member.id, amount_pi: 5, payout_type: "SALARY" } });
  assert.equal(r.status, 200);
  assert.equal(r.body.status, "recorded");
  assert.equal(r.body.username, "mia");
  const [payout] = await sql`SELECT tx_hash FROM staff_payouts`;
  assert.equal(payout.tx_hash, "SENT_BY_HAND");

  await call("staff", { user: "boss", method: "DELETE", body: { id: member.id } });
  assert.deepEqual((await log()).map((l) => [l.actor_pi_username, l.action, l.target_ref]), [
    ["boss", "TEAM_SAVED", "mia"],
    ["boss", "TEAM_PAYMENT_RECORDED", "mia"],
    ["boss", "TEAM_REMOVED", "mia"]
  ]);
});

test("catalogue, vault and loyalty changes are logged with who made them", async () => {
  await call("vault", { user: "boss", body: { bar_code: "B9", serial_number: "S9", refinery: "PAMP", grams: 5 } });
  await call("orders", { user: "boss", body: { action: "award_stamps", pi_username: "alice", bonus_cmx: 1 } });
  await call("catalog", { user: "boss", method: "DELETE", body: { id: "ring" } });
  assert.deepEqual((await log()).map((l) => l.action), ["BAR_ADDED", "LOYALTY_BONUS", "ITEM_DELETED"]);
});

test("only the owner can read the activity log, newest first", async () => {
  await call("staff", { user: "boss", body: { pi_username: "mia", role: "MANAGER" } });
  await call("vault", { user: "boss", body: { bar_code: "B9", serial_number: "S9", refinery: "PAMP", grams: 5 } });
  const read = (user) => call("staff", { method: "GET", user, query: { view: "log" } });
  assert.equal((await read(null)).status, 401);
  assert.equal((await read("alice")).status, 403);
  assert.equal((await read("mia")).status, 403);
  const r = await read("boss");
  assert.equal(r.status, 200);
  assert.deepEqual(r.body.log.map((l) => l.action), ["BAR_ADDED", "TEAM_SAVED"]);
});
