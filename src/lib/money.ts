// The app's copy of the money maths in api/_lib/money.js. tests/parity.test.mjs keeps them in step.
import rules from "../../shared/rules.json" with { type: "json" };
import couriers from "../../shared/couriers.json" with { type: "json" };

export const RULES = rules;

const round = (n: number, dp: number) => Number(n.toFixed(dp));

export const piFromUsd = (usd: number, rate: number) => Math.max(rules.minPiAmount, round(usd / (rate || 1), 4));

/** Genesis pass holders pay less workmanship on COMEX's own pieces. */
export const holderFee = (fee: number, holder: boolean) => (holder ? round(fee * (1 - rules.holderFeeDiscount), 2) : fee);

/** A piece tagged like this is sold to pass holders only. */
export const HOLDERS_ONLY = "GENESIS ONLY";

export function shopCharge(o: { mode: string; cmx: number; fee: number; qty: number; unit: number; loyaltyCmx?: number }) {
  const loyaltyCmx = o.loyaltyCmx || 0;
  const raw = o.mode === "REDEEM_CMX" ? o.fee * o.qty : o.cmx * o.qty * o.unit + o.fee * o.qty;
  const redeemCmx = loyaltyCmx > 0
    ? round(Math.min(loyaltyCmx, rules.maxRedeemCmx, Math.max(0, raw - rules.minShopChargeUsd) / (o.unit || 1)), 4)
    : 0;
  const chargeUsd = Math.max(rules.minShopChargeUsd, round(raw - redeemCmx * o.unit, 2));
  return { chargeUsd, redeemCmx };
}

export interface Courier { id: string; name: string; feeUsd: number; insuranceRate: number }
export const COURIERS: Courier[] = couriers;

/** Delivery fee plus insurance on what the parcel holds (gold and workmanship). */
export function courierUsd(courier: Courier, o: { cmx: number; fee: number; qty: number; unit: number }) {
  return round(courier.feeUsd + (o.cmx * o.unit + o.fee) * o.qty * courier.insuranceRate, 2);
}

/** Gold a Pi amount buys today, in grams. 0 when a price is missing. */
export const gramsForPi = (pi: number, piUsd: number, unit: number) => (piUsd > 0 && unit > 0 ? (pi * piUsd * rules.gramsPerCmx) / unit : 0);
