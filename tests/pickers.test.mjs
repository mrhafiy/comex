import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { call, sql, resetDb, wallet } from "./harness.mjs";

beforeEach(resetDb);

const quote = (ccy) => call("vault", { method: "GET", query: { ccy } });

test("a chosen display currency comes back with its own rate", async () => {
  const r = await quote("MYR");
  assert.equal(r.body.localCcy, "MYR");
  assert.equal(r.body.fxRate, 4.45);
});

test("a currency with no rate falls back to US dollars", async () => {
  const r = await quote("VND");
  assert.equal(r.body.localCcy, "USD");
  assert.equal(r.body.fxRate, 1);
});

test("an 18K piece is listed as 18K", async () => {
  await sql`INSERT INTO vendors (slug, shop_name, owner_pi_uid, owner_pi_username, payout_wallet, commission_bps, status)
            VALUES (${"kedai"}, ${"Kedai Emas"}, ${"uid-sam"}, ${"sam"}, ${wallet("B")}, ${450}, ${"VERIFIED"})`;
  await sql`INSERT INTO vendor_members (vendor_id, pi_username, role, invited_by) VALUES (${1}, ${"sam"}, ${"VENDOR_OWNER"}, ${"sam"})`;
  const r = await call("vendors", { user: "sam", body: { action: "add_product", vendor_id: 1, name: "Bangle", purity: "750 (18K)", cmx: 750, grams: 10, fee: 20 } });
  assert.ok(r.status < 300, JSON.stringify(r.body));
  const [item] = await sql`SELECT purity FROM catalog_items`;
  assert.equal(item.purity, "750 (18K)");
});
