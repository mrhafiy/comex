// What a payment should cost and what it buys, worked out on the server from the payment's details.
const plans = require("../../shared/plans.json");
const builtIn = require("../../shared/catalog.json");
const money = require("./money");
const { getGoldUsdPerGram, getPiUsdRate } = require("./price");
const { isHolder } = require("./holder");

// A piece tagged like this is sold to Genesis pass holders only.
const HOLDERS_ONLY = "GENESIS ONLY";

async function findItem(sql, id) {
  const rows = sql ? await sql`SELECT cmx, fee, is_active, name, vendor_id, badge FROM catalog_items WHERE id = ${id}` : [];
  if (rows.length) return rows[0].is_active === false ? null : { cmx: Number(rows[0].cmx), fee: Number(rows[0].fee), name: rows[0].name, onlyOne: Boolean(rows[0].vendor_id), holdersOnly: rows[0].badge === HOLDERS_ONLY };
  return builtIn.find((i) => i.id === id) || null;
}

// A store chosen by the customer, safe to print on the order.
const storeTag = (slug) => (/^[a-z0-9-]{1,60}$/.test(String(slug || "")) ? ` • Store: ${slug}` : "");

// Returns null for something we don't sell, and { paused: true } when there is no Pi price.
async function quote(sql, meta, username, uid) {
  const type = meta?.type;

  // Store plans are priced in Pi, so they need no rate.
  if (type === "VENDOR_PLAN") {
    const plan = plans.store.find((p) => p.id === Number(meta.serviceId));
    return plan ? { pi: plan.pi, cmx: 0, orderType: null } : null;
  }
  if (!["SUBSCRIPTION", "BUY_GOLD", "REDEEM_CMX", "DIRECT_ORDER"].includes(type)) return null;

  const [gold, { piUsd }] = await Promise.all([getGoldUsdPerGram(), getPiUsdRate()]);
  if (!piUsd) return { paused: true };
  const unit = money.unitUsd(gold.goldUsdPerGram);
  const toPi = (usd) => money.piFromUsd(usd, piUsd);

  if (type === "SUBSCRIPTION") {
    const plan = plans.autoSave.find((p) => p.serviceId === Number(meta.serviceId));
    if (!plan) return null;
    return {
      pi: toPi(plan.cmxMonthly * unit), cmx: plan.cmxMonthly, orderType: "BUY_GOLD", mode: "AUTO_SAVE_VAULT",
      label: `Auto-Save Plan #${plan.serviceId} (${plan.gramsMonthly}g)${storeTag(meta.vendor_slug)}`
    };
  }

  if (type === "BUY_GOLD") {
    const cmx = Number(meta.cmx);
    if (!(cmx > 0) || cmx > money.rules.singleTxCmxCap) return null;
    return {
      pi: toPi(cmx * unit), cmx, orderType: "BUY_GOLD", mode: "WALLET_MINT",
      label: `${(cmx * money.rules.gramsPerCmx).toFixed(3)}g Bullion Buy${storeTag(meta.vendor_slug)}`
    };
  }

  const item = await findItem(sql, String(meta.item || ""));
  const qty = Number(meta.qty);
  // A store lists one actual piece, so it can't be bought twice over.
  if (!item || !Number.isInteger(qty) || qty < 1 || qty > (item.onlyOne ? 1 : 100)) return null;

  // Delivery is only what the customer paid for: no courier on the payment means shop pickup.
  const courier = meta.courier ? money.couriers.find((c) => c.id === meta.courier) : null;
  if (meta.courier && !courier) return null;

  let loyaltyCmx = 0;
  if (sql && Number(meta.redeem_cmx) > 0) {
    const p = await sql`SELECT loyalty_cmx FROM pioneer_profiles WHERE pi_username = ${username}`;
    loyaltyCmx = Math.min(Number(p[0]?.loyalty_cmx || 0), Number(meta.redeem_cmx));
  }
  // A store's workmanship is the store's money, so the pass discount covers COMEX's own pieces.
  const holder = (item.holdersOnly || !item.onlyOne) && (await isHolder(sql, uid));
  if (item.holdersOnly && !holder) return null;
  const fee = money.holderFee(item.fee, holder && !item.onlyOne);
  const { chargeUsd, redeemCmx } = money.shopCharge({ mode: type, cmx: item.cmx, fee, qty, unit, loyaltyCmx });
  const deliveryUsd = courier ? money.courierUsd(courier, { cmx: item.cmx, fee: item.fee, qty, unit }) : 0;
  return {
    pi: toPi(money.round(chargeUsd + deliveryUsd, 2)),
    courierPi: courier ? toPi(deliveryUsd) : 0,
    mode: courier ? "DELIVERY" : "COUNTER_PICKUP",
    cmx: item.cmx * qty,
    orderType: type === "REDEEM_CMX" ? "PHYSICAL_CLAIM" : "BUY_GOLD",
    redeemCmx,
    label: `${qty} x ${item.name} (${type === "REDEEM_CMX" ? "Redeem" : "Shop"})${courier ? ` • ${courier.name}` : ""}`
  };
}

module.exports = { quote };
