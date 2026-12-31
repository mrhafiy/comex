// Reserving a partner-store piece for a paid order, and the pickup PIN that goes with it.
const crypto = require("crypto");
const pi = require("./_pi");
const { quote } = require("./_checkout");
const { claimPayment, releasePayment } = require("./_ledger");
const { expireStorePlans } = require("./_vendorPlan");

const UNCONFIRMED = "We couldn't confirm your payment. Please contact the store.";

const hashPin = (pin, salt) =>
  crypto.createHash("sha256").update(`${String(pin).trim()}:${String(salt)}`).digest("hex");

const newPin = () => String(crypto.randomInt(100000, 999999));

// Replaces the PIN on an order still waiting to be collected. Only its fingerprint is kept.
async function reissuePin(sql, orderCode) {
  const pin = newPin();
  await sql`UPDATE vendor_escrow_orders SET handover_pin_hash = ${hashPin(pin, orderCode)} WHERE order_code = ${orderCode}`;
  return pin;
}

async function createStoreOrder(sql, { paymentId, itemId, session }) {
  const refuse = (status, error) => ({ status, body: { error } });
  const found = await pi.getPayment(paymentId);
  if (!found.ok || !pi.isSettled(found.data, session.uid) || found.data.metadata?.item !== itemId) {
    return refuse(400, UNCONFIRMED);
  }
  // /api/orders must already have checked that this payment covers the price.
  const checked = await sql`
    SELECT 1 AS ok FROM used_payments
    WHERE payment_id = ${paymentId} AND purpose = 'ORDER' AND verified = TRUE AND pi_username = ${session.username}
  `;
  if (!checked.length) return refuse(400, UNCONFIRMED);

  const [item] = await sql`SELECT * FROM catalog_items WHERE id = ${itemId}`;
  if (!item || !item.vendor_id) return refuse(404, "Store product not found");
  // Delivery only if its fee was part of the payment, whatever the request says.
  const mode = found.data.metadata.courier ? "DELIVERY" : "COUNTER_PICKUP";

  // The courier fee isn't the store's money, so it comes off before the store's share.
  // Without a Pi price the fee can't be worked out, so nothing is reserved yet.
  const paidFor = found.data.metadata.courier ? await quote(sql, found.data.metadata, session.username) : null;
  if (paidFor?.paused) return refuse(503, "Something went wrong. Please try again.");

  const txid = String(found.data.transaction?.txid || "").slice(0, 90);
  if (!(await claimPayment(sql, paymentId, "ESCROW", session.username))) {
    // Asked again for an order already made: the same buyer gets a fresh PIN.
    const [mine] = await sql`
      SELECT order_code, vendor_net_pi, platform_fee_pi FROM vendor_escrow_orders
      WHERE ${txid} <> '' AND payment_txid = ${txid} AND item_id = ${itemId}
        AND LOWER(buyer_pi_username) = LOWER(${session.username}) AND escrow_status = 'PAID_ESCROW'
    `;
    if (!mine) return refuse(409, "This payment has already been used.");
    const pin = await reissuePin(sql, mine.order_code);
    return { status: 200, body: { ok: true, ...mine, handover_pin: pin } };
  }
  // One statement, so two buyers cannot both reserve the same piece.
  const reserved = await sql`
    UPDATE catalog_items SET stock_state = 'SOLD_PENDING_HANDOVER', is_active = FALSE, updated_at = NOW()
    WHERE id = ${itemId} AND stock_state = 'IN_STOCK' RETURNING id
  `;
  if (!reserved.length) {
    await releasePayment(sql, paymentId, "ESCROW");
    return refuse(409, "Sorry, this piece has just sold. Please contact the store.");
  }

  await expireStorePlans(sql);
  const [vendor] = await sql`SELECT commission_bps FROM vendors WHERE id = ${item.vendor_id}`;
  const bps = Number(vendor?.commission_bps || 350);
  const grossPi = Number(Math.max(0, Number(found.data.amount) - (paidFor?.courierPi || 0)).toFixed(6));
  const feePi = Number(((grossPi * bps) / 10000).toFixed(6));
  const netPi = Number((grossPi - feePi).toFixed(6));
  const orderCode = "ESC-" + crypto.randomBytes(3).toString("hex").toUpperCase();
  const pin = newPin();

  await sql`
    INSERT INTO vendor_escrow_orders (order_code, vendor_id, branch_id, item_id, buyer_pi_uid, buyer_pi_username, fulfillment_mode, gross_pi, platform_fee_pi, vendor_net_pi, payment_txid, handover_pin_hash, escrow_status)
    VALUES (${orderCode}, ${item.vendor_id}, ${item.branch_id}, ${itemId}, ${session.uid || ""}, ${session.username}, ${mode}, ${grossPi}, ${feePi}, ${netPi}, ${txid}, ${hashPin(pin, orderCode)}, 'PAID_ESCROW')
  `;
  return { status: 200, body: { ok: true, order_code: orderCode, handover_pin: pin, vendor_net_pi: netPi, platform_fee_pi: feePi } };
}

module.exports = { createStoreOrder, reissuePin, hashPin };
