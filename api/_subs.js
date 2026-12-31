// Monthly plans on Pi's Subscription contract (Pi Testnet only, contract v1).
// The customer approves the plan in their Pi Wallet. The owner collects renewals from their own
// wallet in Pi Browser, so no wallet secret is kept here. We only read the contract, and give
// gold (or a lower store fee) for periods the contract shows as paid.
const plans = require("../shared/plans.json");
const { verifyPiSession } = require("./_auth");
const { claimPayment, releasePayment } = require("./_ledger");
const { rules, round, unitUsd, rebateCmx, computeTier } = require("./_money");
const { getGoldUsdPerGram, getPiUsdRate } = require("./_price");
const { NET_PASS, IS_TESTNET, RPC_URL, isHolder } = require("./_holder");
const { sendGold } = require("./_sendGold");
const { setStorePlan } = require("./_vendorPlan");

const contractId = () => process.env.PI_SUB_CONTRACT_ID || "CCUF75B6W3HRJTJD6O7OXNI72HGJ7DERZ5MUNOMFMSK23ME5GUIKPFYV";
const merchant = () => (process.env.PI_SUB_MERCHANT || "").trim();
const isWallet = (w) => /^G[A-Z2-7]{55}$/.test(String(w || ""));
const GRACE_SEC = 3 * 86400; // a store keeps its fee this long while a renewal waits to be collected
const BUSY = "Something went wrong. Please try again.";

// Service IDs come from the Pi Developer Portal; env settings override the ones in plans.json.
function offered() {
  const ids = (env, fallback) => (env ? env.split(",").map((s) => Number(s.trim())) : fallback);
  const save = ids(process.env.PI_SUB_SAVE_IDS, plans.autoSave.map((p) => p.serviceId));
  const store = ids(process.env.PI_SUB_STORE_IDS, plans.store.map((p) => p.subServiceId || 0));
  return [
    ...plans.autoSave.map((p, i) => ({ kind: "save", planId: p.serviceId, serviceId: save[i] || 0 })),
    ...plans.store.map((p, i) => ({ kind: "store", planId: p.id, serviceId: store[i] || 0 }))
  ].filter((o) => o.serviceId > 0);
}

// Runs a read on the contract without signing anything. Tries each method name in turn.
async function read(names, args, source) {
  const { rpc, Contract, TransactionBuilder, scValToNative } = require("@stellar/stellar-sdk");
  const server = new rpc.Server(RPC_URL);
  const account = { accountId: () => source, sequenceNumber: () => "0", incrementSequenceNumber: () => {} };
  for (const name of names) {
    const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: NET_PASS })
      .addOperation(new Contract(contractId()).call(name, ...args()))
      .setTimeout(30).build();
    let timer;
    const late = new Promise((resolve) => { timer = setTimeout(resolve, 5000, null); });
    const sim = await Promise.race([server.simulateTransaction(tx), late]).finally(() => clearTimeout(timer));
    if (sim && rpc.Api.isSimulationSuccess(sim) && sim.result) return scValToNative(sim.result.retval);
  }
  throw new Error("contract read failed: " + names[0]);
}

const u64 = (n) => require("@stellar/stellar-sdk").nativeToScVal(BigInt(n), { type: "u64" });
const address = (w) => new (require("@stellar/stellar-sdk").Address)(w).toScVal();

const subsOfWallet = (wallet) => read(["get_subscriber_subs", "get_subscriber_subscriptions"], () => [address(wallet)], wallet);
const subsOfService = (serviceId) => read(["get_merchant_subs", "get_merchant_subscriptions"], () => [address(merchant()), u64(serviceId)], merchant());

const services = new Map();
async function serviceOnChain(serviceId) {
  const key = contractId() + ":" + serviceId;
  const cached = services.get(key);
  if (cached && Date.now() - cached.at < Number(process.env.SUB_CACHE_MS ?? 300000)) return cached.svc;
  const svc = await read(["get_service"], () => [u64(serviceId)], merchant());
  services.set(key, { at: Date.now(), svc });
  return svc;
}

// The plans we can really sell: the service must exist, be open, and pay the owner's wallet.
async function liveOffers() {
  if (!IS_TESTNET || !merchant()) return [];
  if (!isWallet(merchant())) {
    console.error(`PI_SUB_MERCHANT is not a wallet address: it should be G plus 55 characters, but has ${merchant().length}.`);
    return [];
  }
  const found = await Promise.all(offered().map(async (o) => {
    try {
      const svc = await serviceOnChain(o.serviceId);
      if (svc.merchant !== merchant() || !svc.is_active) {
        console.error("subscription service", o.serviceId, svc.is_active ? "pays " + svc.merchant + ", not PI_SUB_MERCHANT" : "is closed");
        return null;
      }
      return { ...o, pricePi: Number(svc.price) / 1e7, periodSec: Number(svc.period_secs) };
    } catch (err) {
      console.error("subscription service", o.serviceId, err.message);
      return null;
    }
  }));
  return found.filter(Boolean);
}

// Periods the contract shows as paid for.
function paidPeriods(sub) {
  const period = Number(sub.period_secs);
  const base = Number(sub.trial_end_ts) || Number(sub.created_at);
  const end = Number(sub.service_end_ts);
  const next = Number(sub.next_charge_ts) || end;
  return period > 0 ? Math.max(0, Math.min(200, Math.floor((Math.min(end, next) - base) / period))) : 0;
}

// Gold worth what was actually paid, at today's price.
async function addSaving(sql, { sub, n, username, uid, wallet, piUsd, unit }) {
  const cmx = round(((Number(sub.price) / 1e7) * piUsd) / unit, 4);
  if (!(cmx > 0)) return;
  const grams = round(cmx * rules.gramsPerCmx, 4);
  const code = "CMX-" + Math.floor(100000 + Math.random() * 900000);
  const ref = `SUB-${Number(sub.sub_id)}-${n}`;
  const label = `Auto-Save payment ${n} (${grams}g)`;
  await sql`
    INSERT INTO orders (order_code, pi_username, wallet_address, order_type, cmxgold_amount, item_label, fulfillment_mode, tx_hash, status)
    VALUES (${code}, ${username}, ${wallet}, ${"BUY_GOLD"}, ${cmx}, ${label}, ${"AUTO_SAVE_VAULT"}, ${ref}, ${"PENDING"})
  `;
  const holder = uid ? await isHolder(sql, uid) : false;
  const rebate = rebateCmx(cmx, holder ? rules.holderRewardTimes : 1);
  await sql`INSERT INTO pioneer_profiles (pi_username) VALUES (${username}) ON CONFLICT (pi_username) DO NOTHING`;
  const saved = await sql`
    UPDATE pioneer_profiles
    SET loyalty_cmx = loyalty_cmx + ${rebate}, total_orders = total_orders + 1, total_grams = total_grams + ${grams}, updated_at = NOW()
    WHERE pi_username = ${username}
    RETURNING total_grams
  `;
  await sql`UPDATE pioneer_profiles SET tier = ${computeTier(Number(saved[0]?.total_grams || 0))} WHERE pi_username = ${username}`;

  if (!process.env.DIST_SECRET || !process.env.ISSUER_PUBLIC) return;
  try {
    const hash = await sendGold(wallet, cmx);
    if (hash) await sql`UPDATE orders SET status = 'COMPLETED', tx_hash = ${hash} WHERE order_code = ${code}`;
  } catch (err) {
    console.error("subscription gold delivery", ref, err);
    await sql`UPDATE orders SET status = 'AWAITING_PAYMENT_CHECK', item_label = ${"[Check wallet first] " + label} WHERE order_code = ${code}`;
  }
}

const tag = () => contractId().slice(0, 8);

// Who a subscription belongs to. The app records the request just before the wallet asks the customer
// to approve, so an account can only claim a plan that started right after its own request. Two
// accounts asking for the same wallet means neither gets it until the owner has looked.
async function ownerOf(sql, sub, o, wallet) {
  const subKey = `subown:${tag()}:${Number(sub.sub_id)}`;
  const claimed = await sql`SELECT pi_username, purpose FROM used_payments WHERE payment_id = ${subKey} ORDER BY purpose`;
  const main = claimed.find((r) => r.purpose === "SUB");
  if (main) {
    const extra = claimed.find((r) => r.purpose.startsWith("SUB_AT:"));
    const [, , vendorId, uid] = (extra?.purpose || "").split(":");
    return { username: main.pi_username, vendorId: Number(vendorId) || 0, uid: uid || "" };
  }
  const prefix = `subint:${tag()}:${wallet}:${o.serviceId}:%`;
  const started = Number(sub.created_at);
  const asks = await sql`
    SELECT payment_id, pi_username FROM used_payments
    WHERE purpose = 'SUB_INTENT' AND payment_id LIKE ${prefix}
      AND EXTRACT(EPOCH FROM created_at) BETWEEN ${started - 3600} AND ${started + 120}
    ORDER BY created_at DESC
  `;
  if (new Set(asks.map((a) => a.pi_username)).size !== 1) return null;
  const [, , , , uid, vendorId] = asks[0].payment_id.split(":");
  const username = asks[0].pi_username;
  if (!(await claimPayment(sql, subKey, "SUB", username))) return ownerOf(sql, sub, o, wallet);
  await claimPayment(sql, subKey, `SUB_AT:${o.serviceId}:${Number(vendorId) || 0}:${uid}:${wallet}`, username);
  return { username, vendorId: Number(vendorId) || 0, uid };
}

// Gives what the paid periods are worth, once each.
async function settle(sql, sub, o, owner, ctx) {
  const paid = paidPeriods(sub);
  if (o.kind === "store") {
    const plan = plans.store.find((p) => p.id === o.planId);
    const end = Number(sub.service_end_ts) + (sub.auto_renew ? GRACE_SEC : 0);
    if (plan && owner.vendorId && paid > 0 && end > Date.now() / 1000) await setStorePlan(sql, owner.vendorId, plan.bps, end);
    return 0;
  }
  let added = 0;
  for (let n = 1; n <= paid; n++) {
    const key = `sub:${tag()}:${Number(sub.sub_id)}:${n}`;
    const done = await sql`SELECT 1 AS ok FROM used_payments WHERE payment_id = ${key} AND purpose = 'SUB_PERIOD'`;
    if (done.length) continue;
    const price = await ctx.price();
    if (!price) break; // no trusted price right now; it is added next time
    if (!(await claimPayment(sql, key, "SUB_PERIOD", owner.username))) continue;
    try {
      await addSaving(sql, { sub, n, username: owner.username, uid: owner.uid, wallet: sub.subscriber, ...price });
      added++;
    } catch (err) {
      await releasePayment(sql, key, "SUB_PERIOD");
      throw err;
    }
  }
  return added;
}

function pricer(breaker) {
  let found;
  return () => (found ||= (async () => {
    const [guard, gold, { piUsd }] = await Promise.all([breaker(), getGoldUsdPerGram(), getPiUsdRate()]);
    return guard.safe && piUsd ? { piUsd, unit: unitUsd(gold.goldUsdPerGram) } : null;
  })());
}

const view = (sub, o) => ({
  kind: o.kind,
  planId: o.planId,
  serviceId: o.serviceId,
  subId: String(sub.sub_id),
  wallet: sub.subscriber,
  pricePi: Number(sub.price) / 1e7,
  autoRenew: Boolean(sub.auto_renew),
  createdAt: Number(sub.created_at),
  periodSec: Number(sub.period_secs),
  endsAt: Number(sub.service_end_ts)
});

// The signed-in customer's plans, settled as we go.
async function myPlans(sql, offers, session, breaker) {
  const rows = await sql`
    SELECT payment_id FROM used_payments
    WHERE pi_username = ${session.username} AND purpose = 'SUB_INTENT' AND payment_id LIKE ${`subint:${tag()}:%`}
  `;
  const mine = await sql`
    SELECT purpose FROM used_payments WHERE pi_username = ${session.username} AND purpose LIKE 'SUB_AT:%' AND payment_id LIKE ${`subown:${tag()}:%`}
  `;
  const wallets = [...new Set([...rows.map((r) => r.payment_id.split(":")[2]), ...mine.map((r) => r.purpose.split(":")[4])])].filter(isWallet).slice(0, 4);
  const ctx = { price: pricer(breaker) };
  const list = [];
  let added = 0;
  let waiting = false;
  for (const wallet of wallets) {
    for (const sub of await subsOfWallet(wallet)) {
      const o = offers.find((x) => x.serviceId === Number(sub.service_id));
      if (!o) continue;
      const owner = await ownerOf(sql, sub, o, wallet);
      if (!owner) { waiting = true; continue; }
      if (owner.username !== session.username) continue;
      added += await settle(sql, sub, o, owner, ctx);
      list.push({ ...view(sub, o), vendorId: owner.vendorId });
    }
  }
  return { list, added, waiting };
}

// Owner only: how many renewals are due, and settle everything already collected.
async function allPlans(sql, offers, breaker) {
  const ctx = { price: pricer(breaker) };
  const now = Date.now() / 1000;
  const out = [];
  let added = 0;
  for (const o of offers) {
    const subs = await subsOfService(o.serviceId);
    let due = 0;
    for (const sub of subs) {
      if (sub.auto_renew && Number(sub.next_charge_ts) <= now) due++;
      const owner = await ownerOf(sql, sub, o, sub.subscriber);
      if (owner) added += await settle(sql, sub, o, owner, ctx);
    }
    out.push({ serviceId: o.serviceId, kind: o.kind, total: subs.length, due });
  }
  return { services: out, added };
}

async function handle(req, res, sql, breaker) {
  const { action } = req.body;
  const offers = await liveOffers();
  const session = await verifyPiSession(req);

  if (action === "subs") {
    const shown = offers.map(({ kind, planId, serviceId, pricePi, periodSec }) => ({ kind, planId, serviceId, pricePi, periodSec }));
    if (!session || !sql || !offers.length) return res.status(200).json({ offers: shown, mine: [] });
    try {
      const { list, added, waiting } = await myPlans(sql, offers, session, breaker);
      return res.status(200).json({ offers: shown, mine: list, added, waiting });
    } catch (err) {
      console.error("subscriptions", err);
      return res.status(200).json({ offers: shown, mine: [], unread: true });
    }
  }

  if (!session) return res.status(401).json({ error: "Please sign in again." });
  if (!sql) return res.status(503).json({ error: BUSY });

  if (action === "sub_start") {
    const serviceId = Number(req.body.serviceId);
    const o = offers.find((x) => x.serviceId === serviceId);
    const wallet = String(req.body.wallet || "").trim();
    if (!o) return res.status(400).json({ error: "This plan isn't available right now." });
    if (!isWallet(wallet)) return res.status(400).json({ error: "Add your wallet address first." });
    let vendorId = 0;
    if (o.kind === "store") {
      vendorId = Number(req.body.vendor_id) || 0;
      const owns = await sql`SELECT 1 AS ok FROM vendor_members WHERE vendor_id = ${vendorId} AND LOWER(pi_username) = ${session.username.toLowerCase()} AND role = 'VENDOR_OWNER'`;
      if (!owns.length) return res.status(403).json({ error: "Only the store owner can choose a plan." });
    }
    const key = `subint:${tag()}:${wallet}:${serviceId}:${session.uid}:${vendorId}`;
    await sql`DELETE FROM used_payments WHERE payment_id = ${key} AND purpose = 'SUB_INTENT' AND created_at < NOW() - INTERVAL '50 minutes'`;
    await claimPayment(sql, key, "SUB_INTENT", session.username);
    return res.status(200).json({ ok: true, serviceId });
  }

  const owner = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();
  if (session.username.toLowerCase() !== owner) return res.status(403).json({ error: "Owner access only" });
  const { services: list, added } = await allPlans(sql, offers, breaker);
  return res.status(200).json({ merchant: merchant(), services: list, added });
}

module.exports = { handle, liveOffers, paidPeriods };
