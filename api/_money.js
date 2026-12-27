// Money rules used by the server. The app's copy of the same maths is src/lib/money.ts,
// and tests/parity.test.mjs keeps the two in step. Numbers live in shared/rules.json.
const rules = require("../shared/rules.json");

const round = (n, dp) => Number(n.toFixed(dp));

// US dollars per 1 Pi used for charging. Set PI_USD_RATE to change it for app and server together.
const piUsdRate = () => (Number(process.env.PI_USD_RATE) > 0 ? Number(process.env.PI_USD_RATE) : rules.piUsdRate);

const unitUsd = (goldUsdPerGram) => round(goldUsdPerGram * rules.gramsPerCmx, 2);

const piFromUsd = (usd, rate = piUsdRate()) => Math.max(rules.minPiAmount, round(usd / rate, 4));

function shopCharge({ mode, cmx, fee, qty, unit, loyaltyCmx = 0 }) {
  const raw = mode === "REDEEM_CMX" ? fee * qty : cmx * qty * unit + fee * qty;
  const redeemCmx = loyaltyCmx > 0
    ? round(Math.min(loyaltyCmx, Math.max(0, raw - rules.minShopChargeUsd) / (unit || 1)), 4)
    : 0;
  const chargeUsd = Math.max(rules.minShopChargeUsd, round(raw - redeemCmx * unit, 2));
  return { chargeUsd, redeemCmx };
}

const rebateCmx = (cmx) => Math.max(rules.loyaltyMinCmx, round(cmx * rules.loyaltyRate, 4));

module.exports = { rules, round, piUsdRate, unitUsd, piFromUsd, shopCharge, rebateCmx };
