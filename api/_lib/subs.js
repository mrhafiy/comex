// Monthly plans on Pi's Subscription contract (Pi Testnet only, contract v1).
// The customer approves the plan in their Pi Wallet. The owner collects renewals from their own
// wallet in Pi Browser, so no wallet secret is kept here. We only read the contract, and give
// gold (or a lower store fee) for periods the contract shows as paid.
const crypto = require("node:crypto");
const plans = require("../../shared/plans.json");
const {
  GRACE_SEC,
  DEFAULT_CACHE_TTL_MS,
  MAX_PAID_PERIODS,
  INTENT_BEFORE_SEC,
  INTENT_AFTER_SEC,
  MAX_WALLETS_PER_USER,
  COLLECT_CONCURRENCY,
  isWallet,
  stroopsToPi,
  getContractId,
  getContractTag,
  encodeSubOwnerKey,
  encodeSubPeriodKey,
  encodeSubIntentKey,
  parseSubIntentKey,
  encodeSubAtPurpose,
  parseSubAtPurpose
} = require("../../shared/subs-config");
const { u64, address, readContract } = require("../../shared/subs-rpc");
const { ORDER_TRANSITIONS, assertTransition } = require("../../shared/state-machines");
const { verifyPiSession } = require("./auth");
const { claimPayment, releasePayment } = require("./ledger");
const { rules, round, unitUsd, rebateCmx, computeTier } = require("./money");
const { getGoldUsdPerGram, getPiUsdRate } = require("./price");
const { NET_PASS, IS_TESTNET, RPC_URL, isHolder } = require("./holder");
const { sendGold } = require("./sendGold");
const { setStorePlan } = require("./vendorPlan");

const BUSY = "Something went wrong. Please try again.";
const merchant = () => (process.env.PI_SUB_MERCHANT || "").trim();

const apiError = (code, message, retryable = false) => ({
  code,
  message,
  retryable,
  error: message // backward compatibility for existing UI callers & tests
});

// Runs a DB transaction when the driver exposes sql.begin; otherwise executes inline (e.g., mock test harness).
async function runInTx(sql, fn) {
  if (typeof sql.begin === "function") return sql.begin(fn);
  return fn(sql);
}

// Runs async work over items with bounded concurrency to stay within serverless time budgets.
async function mapWithConcurrency(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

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

const read = (names, args, source) =>
  readContract({
    contractId: getContractId(),
    rpcUrl: RPC_URL,
    networkPassphrase: NET_PASS,
    names,
    args,
    source
  });

const subsOfWallet = (wallet) =>
  read(["get_subscriber_subs", "get_subscriber_subscriptions"], () => [address(wallet)], wallet);

const subsOfService = (serviceId) =>
  read(["get_merchant_subs", "get_merchant_subscriptions"], () => [address(merchant()), u64(serviceId)], merchant());

const services = new Map();
function pruneServiceCache(now, ttl) {
  for (const [key, entry] of services) {
    if (now - entry.at >= ttl) services.delete(key);
  }
}

async function serviceOnChain(serviceId) {
  const ttl = Number(process.env.SUB_CACHE_MS ?? DEFAULT_CACHE_TTL_MS);
  const now = Date.now();
  const key = `${getContractId()}:${serviceId}`;
  const cached = services.get(key);
  if (cached && now - cached.at < ttl) return cached.svc;
  if (services.size > 64) pruneServiceCache(now, ttl);
  const svc = await read(["get_service"], () => [u64(serviceId)], merchant());
  services.set(key, { at: now, svc });
  return svc;
}

// The plans we can really sell: the service must exist, be open, and pay the owner's wallet.
async function liveOffers() {
  const merch = merchant();
  if (!IS_TESTNET || !merch) return [];
  if (!isWallet(merch)) {
    console.error(`PI_SUB_MERCHANT is not a wallet address: it should be G plus 55 characters, but has ${merch.length}.`);
    return [];
  }
  const found = await Promise.all(
    offered().map(async (o) => {
      try {
        const svc = await serviceOnChain(o.serviceId);
        if (svc.merchant !== merch || !svc.is_active) {
          console.error(
            "subscription service",
            o.serviceId,
            svc.is_active ? "pays " + svc.merchant + ", not PI_SUB_MERCHANT" : "is closed"
          );
          return null;
        }
        return { ...o, pricePi: stroopsToPi(svc.price), periodSec: Number(svc.period_secs) };
      } catch (err) {
        console.error("subscription service", o.serviceId, err.message);
        return null;
      }
    })
  );
  return found.filter(Boolean);
}

// Periods the contract shows as paid for.
function paidPeriods(sub) {
  const period = Number(sub.period_secs);
  const base = Number(sub.trial_end_ts) || Number(sub.created_at);
  const end = Number(sub.service_end_ts);
  const next = Number(sub.next_charge_ts) || end;
  if (!(period > 0)) return 0;
  return Math.max(0, Math.min(MAX_PAID_PERIODS, Math.floor((Math.min(end, next) - base) / period)));
}

const generateOrderCode = () => "CMX-" + crypto.randomInt(100000, 1000000);

// Gold worth what was actually paid, at today's price.
async function addSaving(sql, { sub, n, username, uid, wallet, piUsd, unit }) {
  const cmx = round((stroopsToPi(sub.price) * piUsd) / unit, 4);
  if (!(cmx > 0)) return;
  const grams = round(cmx * rules.gramsPerCmx, 4);
  const code = generateOrderCode();
  const ref = `SUB-${Number(sub.sub_id)}-${n}`;
  const label = `Auto-Save payment ${n} (${grams}g)`;

  await sql`
    INSERT INTO orders (order_code, pi_username, wallet_address, order_type, cmxgold_amount, item_label, fulfillment_mode, tx_hash, status)
    VALUES (${code}, ${username}, ${wallet}, ${"BUY_GOLD"}, ${cmx}, ${label}, ${"AUTO_SAVE_VAULT"}, ${ref}, ${"PENDING"})
  `;

  // The order now exists, so nothing below may throw: that would add and send this payment again.
  try {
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
  } catch (err) {
    console.error("subscription reward", ref, err);
  }

  if (!process.env.DIST_SECRET || !process.env.ISSUER_PUBLIC) return;
  try {
    const hash = await sendGold(wallet, cmx);
    if (hash) {
      const nextStatus = assertTransition(ORDER_TRANSITIONS, "PENDING", "COMPLETED", "order");
      await sql`UPDATE orders SET status = ${nextStatus}, tx_hash = ${hash} WHERE order_code = ${code}`;
    }
  } catch (err) {
    console.error("subscription gold delivery", ref, err);
    try {
      // The label is what staff see, so the warning not to send twice goes there.
      const nextStatus = assertTransition(ORDER_TRANSITIONS, "PENDING", "AWAITING_PAYMENT_CHECK", "order");
      await sql`UPDATE orders SET status = ${nextStatus}, item_label = ${"[Check wallet first] " + label} WHERE order_code = ${code}`;
    } catch (flagErr) {
      console.error("subscription flag", ref, flagErr);
    }
  }
}

async function readOwnership(sql, subKey) {
  const claimed = await sql`
    SELECT pi_username, purpose FROM used_payments
    WHERE payment_id = ${subKey}
    ORDER BY purpose
  `;
  const main = claimed.find((r) => r.purpose === "SUB");
  if (!main) return null;
  const extra = claimed.find((r) => r.purpose.startsWith("SUB_AT:"));
  const parsed = extra ? parseSubAtPurpose(extra.purpose) : null;
  return {
    username: main.pi_username,
    vendorId: parsed?.vendorId || 0,
    uid: parsed?.uid || "",
    hasMeta: Boolean(parsed)
  };
}

// Who a subscription belongs to. The app records the request just before the wallet asks the customer
// to approve, so an account can only claim a plan that started right after its own request. Two
// accounts asking for the same wallet means neither gets it until the owner has looked.
async function ownerOf(sql, sub, o, wallet) {
  const tag = getContractTag();
  const subKey = encodeSubOwnerKey(sub.sub_id, tag);

  // Bounded retry loop (max 2 reads) prevents infinite recursion if claimPayment contends.
  for (let attempt = 0; attempt < 2; attempt++) {
    const existing = await readOwnership(sql, subKey);
    if (existing) {
      if (existing.hasMeta) {
        return { username: existing.username, vendorId: existing.vendorId, uid: existing.uid };
      }
      // Recover partial claim if SUB was written without SUB_AT metadata.
      const repaired = await findSingleIntent(sql, sub, o, wallet, tag);
      if (repaired && repaired.username === existing.username) {
        const meta = encodeSubAtPurpose(o.serviceId, repaired.vendorId, repaired.uid, wallet);
        await claimPayment(sql, subKey, meta, existing.username);
        return { username: existing.username, vendorId: repaired.vendorId, uid: repaired.uid };
      }
      return { username: existing.username, vendorId: existing.vendorId, uid: existing.uid };
    }

    const match = await findSingleIntent(sql, sub, o, wallet, tag);
    if (!match) return null;

    const meta = encodeSubAtPurpose(o.serviceId, match.vendorId, match.uid, wallet);
    const won = await runInTx(sql, async (tx) => {
      const ok = await claimPayment(tx, subKey, "SUB", match.username);
      if (!ok) return false;
      await claimPayment(tx, subKey, meta, match.username);
      return true;
    });
    if (won) return { username: match.username, vendorId: match.vendorId, uid: match.uid };
  }
  return null;
}

async function findSingleIntent(sql, sub, o, wallet, tag) {
  const prefix = `subint:${tag}:${wallet}:${o.serviceId}:%`;
  const started = Number(sub.created_at);
  const asks = await sql`
    SELECT payment_id, pi_username FROM used_payments
    WHERE purpose = 'SUB_INTENT' AND payment_id LIKE ${prefix}
      AND EXTRACT(EPOCH FROM created_at) BETWEEN ${started - INTENT_BEFORE_SEC} AND ${started + INTENT_AFTER_SEC}
    ORDER BY created_at DESC
  `;
  if (new Set(asks.map((a) => a.pi_username)).size !== 1) return null;
  const parsed = parseSubIntentKey(asks[0].payment_id);
  return {
    username: asks[0].pi_username,
    vendorId: parsed?.vendorId || 0,
    uid: parsed?.uid || ""
  };
}

// Payments of this plan already counted. Subscribing again replaces the old record and may keep its
// number, so the start time is part of the key. Keys written before that count only if they were
// written after this record started.
async function settledPeriods(sql, sub, tag) {
  const prefix = `sub:${tag}:${Number(sub.sub_id)}:%`;
  const rows = await sql`
    SELECT payment_id, EXTRACT(EPOCH FROM created_at) AS at FROM used_payments
    WHERE purpose = 'SUB_PERIOD' AND payment_id LIKE ${prefix}
  `;
  const done = new Map(rows.map((r) => [r.payment_id, Number(r.at)]));
  const started = Number(sub.created_at);
  return (n) =>
    done.has(encodeSubPeriodKey(sub.sub_id, started, n, tag)) ||
    done.get(`sub:${tag}:${Number(sub.sub_id)}:${n}`) >= started - 30;
}

// Tracks the strongest store plan seen per vendor during a settlement pass so a worse sub never downgrades a better one.
function shouldApplyStorePlan(bestPlans, vendorId, bps, end) {
  const prev = bestPlans.get(vendorId);
  if (!prev || bps < prev.bps || (bps === prev.bps && end > prev.end)) {
    bestPlans.set(vendorId, { bps, end });
    return true;
  }
  return false;
}

// Gives what the paid periods are worth, once each.
async function settle(sql, sub, o, owner, ctx) {
  const paid = paidPeriods(sub);
  if (o.kind === "store") {
    const plan = plans.store.find((p) => p.id === o.planId);
    const end = Number(sub.service_end_ts) + (sub.auto_renew ? GRACE_SEC : 0);
    if (
      plan &&
      owner.vendorId &&
      paid > 0 &&
      end > Date.now() / 1000 &&
      shouldApplyStorePlan(ctx.bestStorePlans, owner.vendorId, plan.bps, end)
    ) {
      await setStorePlan(sql, owner.vendorId, plan.bps, end);
    }
    return 0;
  }

  const tag = getContractTag();
  const isDone = await settledPeriods(sql, sub, tag);
  let added = 0;

  for (let n = 1; n <= paid; n++) {
    if (isDone(n)) continue;
    const key = encodeSubPeriodKey(sub.sub_id, sub.created_at, n, tag);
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

function createSettleContext(breaker) {
  let cachedPrice;
  return {
    bestStorePlans: new Map(),
    price: () =>
      (cachedPrice ||= (async () => {
        const [guard, gold, { piUsd }] = await Promise.all([breaker(), getGoldUsdPerGram(), getPiUsdRate()]);
        return guard.safe && piUsd ? { piUsd, unit: unitUsd(gold.goldUsdPerGram) } : null;
      })())
  };
}

const toPlanView = (sub, o) => ({
  kind: o.kind,
  planId: o.planId,
  serviceId: o.serviceId,
  subId: String(sub.sub_id),
  wallet: sub.subscriber,
  pricePi: stroopsToPi(sub.price),
  autoRenew: Boolean(sub.auto_renew),
  createdAt: Number(sub.created_at),
  periodSec: Number(sub.period_secs),
  endsAt: Number(sub.service_end_ts)
});

// The signed-in customer's plans, settled as we go.
async function myPlans(sql, offers, session, breaker) {
  const tag = getContractTag();
  const rows = await sql`
    SELECT payment_id FROM used_payments
    WHERE pi_username = ${session.username} AND purpose = 'SUB_INTENT' AND payment_id LIKE ${`subint:${tag}:%`}
  `;
  const mine = await sql`
    SELECT purpose FROM used_payments
    WHERE pi_username = ${session.username} AND purpose LIKE 'SUB_AT:%' AND payment_id LIKE ${`subown:${tag}:%`}
  `;
  const wallets = [
    ...new Set([
      ...rows.map((r) => parseSubIntentKey(r.payment_id)?.wallet),
      ...mine.map((r) => parseSubAtPurpose(r.purpose)?.wallet)
    ])
  ]
    .filter(isWallet)
    .slice(0, MAX_WALLETS_PER_USER);

  const ctx = createSettleContext(breaker);
  const list = [];
  let added = 0;
  let waiting = false;

  for (const wallet of wallets) {
    for (const sub of await subsOfWallet(wallet)) {
      const o = offers.find((x) => x.serviceId === Number(sub.service_id));
      if (!o) continue;
      const owner = await ownerOf(sql, sub, o, wallet);
      if (!owner) {
        waiting = true;
        continue;
      }
      if (owner.username !== session.username) continue;
      added += await settle(sql, sub, o, owner, ctx);
      list.push({ ...toPlanView(sub, o), vendorId: owner.vendorId });
    }
  }
  return { list, added, waiting };
}

// Owner only: how many renewals are due, and settle everything already collected.
async function allPlans(sql, offers, breaker) {
  const ctx = createSettleContext(breaker);
  const now = Date.now() / 1000;
  let added = 0;

  const out = await mapWithConcurrency(offers, COLLECT_CONCURRENCY, async (o) => {
    const subs = await subsOfService(o.serviceId);
    let due = 0;
    for (const sub of subs) {
      if (sub.auto_renew && Number(sub.next_charge_ts) <= now) due++;
      const owner = await ownerOf(sql, sub, o, sub.subscriber);
      if (owner) added += await settle(sql, sub, o, owner, ctx);
    }
    return { serviceId: o.serviceId, kind: o.kind, total: subs.length, due };
  });

  return { services: out, added };
}

async function handle(req, res, sql, breaker) {
  const { action } = req.body || {};
  const offers = await liveOffers();
  const session = await verifyPiSession(req);

  if (action === "subs") {
    const shown = offers.map(({ kind, planId, serviceId, pricePi, periodSec }) => ({
      kind,
      planId,
      serviceId,
      pricePi,
      periodSec
    }));
    if (!session || !sql || !offers.length) {
      return res.status(200).json({ offers: shown, mine: [] });
    }
    try {
      const { list, added, waiting } = await myPlans(sql, offers, session, breaker);
      return res.status(200).json({ offers: shown, mine: list, added, waiting });
    } catch (err) {
      console.error("subscriptions", err);
      return res.status(200).json({
        offers: shown,
        mine: [],
        unread: true,
        ...apiError("SUBS_READ_FAILED", "Couldn't read your plans right now.", true)
      });
    }
  }

  if (!session) return res.status(401).json(apiError("UNAUTHENTICATED", "Please sign in again."));
  if (!sql) return res.status(503).json(apiError("DB_UNAVAILABLE", BUSY, true));

  if (action === "sub_start") {
    const serviceId = Number(req.body.serviceId);
    const o = offers.find((x) => x.serviceId === serviceId);
    const wallet = String(req.body.wallet || "").trim();
    if (!o) return res.status(400).json(apiError("PLAN_UNAVAILABLE", "This plan isn't available right now."));
    if (!isWallet(wallet)) return res.status(400).json(apiError("WALLET_REQUIRED", "Add your wallet address first."));

    let vendorId = 0;
    if (o.kind === "store") {
      vendorId = Number(req.body.vendor_id) || 0;
      const owns = await sql`
        SELECT 1 AS ok FROM vendor_members
        WHERE vendor_id = ${vendorId} AND LOWER(pi_username) = ${session.username.toLowerCase()} AND role = 'VENDOR_OWNER'
      `;
      if (!owns.length) return res.status(403).json(apiError("FORBIDDEN", "Only the store owner can choose a plan."));
    }

    const key = encodeSubIntentKey(wallet, serviceId, session.uid, vendorId);
    await sql`
      DELETE FROM used_payments
      WHERE payment_id = ${key} AND purpose = 'SUB_INTENT' AND created_at < NOW() - INTERVAL '50 minutes'
    `;
    await claimPayment(sql, key, "SUB_INTENT", session.username);
    return res.status(200).json({ ok: true, serviceId });
  }

  if (action !== "sub_collect") {
    return res.status(400).json(apiError("INVALID_ACTION", "Unknown subscription action."));
  }

  const owner = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();
  if (session.username.toLowerCase() !== owner) {
    return res.status(403).json(apiError("FORBIDDEN", "Owner access only"));
  }
  const { services: list, added } = await allPlans(sql, offers, breaker);
  return res.status(200).json({ merchant: merchant(), services: list, added });
}

module.exports = { handle, liveOffers, paidPeriods };
