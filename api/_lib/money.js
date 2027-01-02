// Money rules used by the server. The app's copy of the same maths is src/lib/money.ts,
// and tests/parity.test.mjs keeps the two in step. Numbers live in shared/rules.json.
const rules = require("../../shared/rules.json");

const round = (n, dp) => Number(n.toFixed(dp));

const unitUsd = (goldUsdPerGram) => round(goldUsdPerGram * rules.gramsPerCmx, 2);

const piFromUsd = (usd, rate) => Math.max(rules.minPiAmount, round(usd / rate, 4));

// Delivery fee plus insurance on what the parcel holds (gold and workmanship).
function courierUsd(courier, { cmx, fee, qty, unit }) {
  return round(courier.feeUsd + (cmx * unit + fee) * qty * courier.insuranceRate, 2);
}

// Genesis pass holders pay less workmanship on COMEX's own pieces.
const holderFee = (fee, holder) => (holder ? round(fee * (1 - rules.holderFeeDiscount), 2) : fee);

function shopCharge({ mode, cmx, fee, qty, unit, loyaltyCmx = 0 }) {
  const raw = mode === "REDEEM_CMX" ? fee * qty : cmx * qty * unit + fee * qty;
  const redeemCmx = loyaltyCmx > 0
    ? round(Math.min(loyaltyCmx, rules.maxRedeemCmx, Math.max(0, raw - rules.minShopChargeUsd) / (unit || 1)), 4)
    : 0;
  const chargeUsd = Math.max(rules.minShopChargeUsd, round(raw - redeemCmx * unit, 2));
  return { chargeUsd, redeemCmx };
}

const rebateCmx = (cmx, times = 1) => Math.max(rules.loyaltyMinCmx, round(cmx * rules.loyaltyRate * times, 4));

// Savings tier by total grams bought.
function computeTier(grams) {
  if (grams >= 20) return "SOVEREIGN";
  if (grams >= 5) return "GOLD";
  if (grams >= 1) return "SILVER";
  return "MEMBER";
}

const couriers = require("../../shared/couriers.json");

module.exports = { rules, couriers, round, unitUsd, piFromUsd, holderFee, shopCharge, courierUsd, rebateCmx, computeTier };
