// What a payment should cost and what it buys, worked out on the server from the payment's details.
const plans = require("../shared/plans.json");
const builtIn = require("../shared/catalog.json");
const money = require("./_money");
const { getGoldUsdPerGram } = require("./_price");

async function findItem(sql, id) {
  const rows = sql ? await sql`SELECT cmx, fee, is_active FROM catalog_items WHERE id = ${id}` : [];
  if (rows.length) return rows[0].is_active === false ? null : { cmx: Number(rows[0].cmx), fee: Number(rows[0].fee) };
  return builtIn.find((i) => i.id === id) || null;
}

async function quote(sql, meta, username) {
  const type = meta?.type;

  if (type === "SUBSCRIPTION") {
    const plan = plans.autoSave.find((p) => p.serviceId === Number(meta.serviceId));
    return plan ? { pi: plan.piMonthly, cmx: plan.cmxMonthly, orderType: "BUY_GOLD" } : null;
  }
  if (type === "VENDOR_PLAN") {
    const plan = plans.store.find((p) => p.id === Number(meta.serviceId));
    return plan ? { pi: plan.pi, cmx: 0, orderType: null } : null;
  }
  if (!["BUY_GOLD", "REDEEM_CMX", "DIRECT_ORDER"].includes(type)) return null;

  const unit = money.unitUsd((await getGoldUsdPerGram()).goldUsdPerGram);

  if (type === "BUY_GOLD") {
    const cmx = Number(meta.cmx);
    if (!(cmx > 0) || cmx > money.rules.singleTxCmxCap) return null;
    return { pi: money.piFromUsd(cmx * unit), cmx, orderType: "BUY_GOLD" };
  }

  const item = await findItem(sql, String(meta.item || ""));
  const qty = Number(meta.qty);
  if (!item || !Number.isInteger(qty) || qty < 1 || qty > 100) return null;

  let loyaltyCmx = 0;
  if (sql && Number(meta.redeem_cmx) > 0) {
    const p = await sql`SELECT loyalty_cmx FROM pioneer_profiles WHERE pi_username = ${username}`;
    loyaltyCmx = Math.min(Number(p[0]?.loyalty_cmx || 0), Number(meta.redeem_cmx));
  }
  const { chargeUsd, redeemCmx } = money.shopCharge({ mode: type, cmx: item.cmx, fee: item.fee, qty, unit, loyaltyCmx });
  return {
    pi: money.piFromUsd(chargeUsd),
    cmx: item.cmx * qty,
    orderType: type === "REDEEM_CMX" ? "PHYSICAL_CLAIM" : "BUY_GOLD",
    redeemCmx
  };
}

module.exports = { quote };
