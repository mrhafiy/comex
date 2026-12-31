const { neon } = require("@neondatabase/serverless");
const { verifyPiSession, cleanText, encryptPII, decryptPII } = require("./_auth");
const { recordAction } = require("./_audit");
const pi = require("./_pi");
const { quote } = require("./_checkout");
const { claimPayment, releasePayment } = require("./_ledger");
const { claimDeposit, releaseDeposit } = require("./_deposit");
const { rules, round, rebateCmx, unitUsd, computeTier } = require("./_money");
const { getGoldUsdPerGram, getPiUsdRate } = require("./_price");
const { rateLimit } = require("./_guard");
const { createStoreOrder } = require("./_storeOrder");
const { isHolder } = require("./_holder");

const DESK = ["OWNER", "MANAGER", "STAFF"];
// The only ways an order may move. Completed and cancelled orders stay that way.
const NEXT = {
  AWAITING_PAYMENT_CHECK: ["PENDING", "CANCELLED"],
  PENDING: ["SHIPPED", "COMPLETED", "CANCELLED"],
  SHIPPED: ["COMPLETED", "CANCELLED"]
};

// What the customer is owed for gold sold back, worked out here so staff never rely on typed text.
async function payoutTag(cmx) {
  const [gold, { piUsd }] = await Promise.all([getGoldUsdPerGram(), getPiUsdRate()]);
  const usd = round(cmx * round(unitUsd(gold.goldUsdPerGram) * rules.buybackRate, 2), 2);
  const inPi = piUsd ? ` = ${round(usd / piUsd, 4)} π` : "";
  // Without a live price the amount needs a second look before it is paid.
  return `[Payout US$${usd.toFixed(2)}${inPi}${gold.liveFeed ? "" : ", check price"}]`;
}

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ orders: [], profile: null });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  try {
    const session = await verifyPiSession(req);
    if (!session) return res.status(401).json({ error: "Please sign in again." });
    const verifiedUser = session.username;
    const uname = verifiedUser.toLowerCase();
    if (req.method === "POST" && !rateLimit(req, res, { key: "order_write", max: 30, windowMs: 60000 })) return;

    const checkPrivileged = async () => {
      if (uname === OWNER) return "OWNER";
      const s = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname}`;
      return s.length ? s[0].role : "USER";
    };

    const getOrCreateProfile = async () => {
      await sql`
        INSERT INTO pioneer_profiles (pi_username)
        VALUES (${verifiedUser})
        ON CONFLICT (pi_username) DO NOTHING
      `;
      const p = await sql`SELECT * FROM pioneer_profiles WHERE pi_username = ${verifiedUser}`;
      return p[0] || { pi_username: verifiedUser, tier: "MEMBER", loyalty_cmx: 0, total_orders: 0, total_grams: 0 };
    };

        if (req.method === "POST" && req.body?.action === "award_stamps") {
      const role = await checkPrivileged();
      if (!DESK.includes(role)) return res.status(403).json({ error: "Team access only" });
      const targetUser = cleanText(req.body?.pi_username, 64).replace(/^@/, "");
      const bonusCmx = Number(req.body?.bonus_cmx ?? 0.25);
      if (!targetUser) return res.status(400).json({ error: "pi_username required" });
      // Reward points pay for gold, so they are handed out in small amounts and never to yourself.
      if (!(bonusCmx > 0 && bonusCmx <= rules.maxBonusCmx)) return res.status(400).json({ error: `You can give up to ${rules.maxBonusCmx} CMX at a time.` });
      if (targetUser.toLowerCase() === uname) return res.status(403).json({ error: "You can't give rewards to yourself." });
      await sql`INSERT INTO pioneer_profiles (pi_username, loyalty_cmx, updated_at) VALUES (${targetUser}, ${bonusCmx}, NOW()) ON CONFLICT (pi_username) DO UPDATE SET loyalty_cmx = pioneer_profiles.loyalty_cmx + ${bonusCmx}, updated_at = NOW()`;
      await recordAction(sql, { actor: verifiedUser, role, action: "LOYALTY_BONUS", target: targetUser, detail: { bonusCmx } });
      return res.status(200).json({ ok: true, pi_username: targetUser, bonus_cmx: bonusCmx });
    }
    if (req.method === "POST" && req.body?.action === "fulfill_order") {
      const role = await checkPrivileged();
      if (!DESK.includes(role)) return res.status(403).json({ error: "Team access only" });
      const code = cleanText(req.body?.order_code, 64);
      const note = cleanText(req.body?.fulfillment_note, 240);
      if (!code) return res.status(400).json({ error: "order_code required" });
      const rows = await sql`UPDATE orders SET status = 'COMPLETED', fulfillment_note = ${note} WHERE order_code = ${code} AND status IN ('PENDING', 'SHIPPED') RETURNING order_code`;
      if (!rows.length) {
        const found = await sql`SELECT 1 AS ok FROM orders WHERE order_code = ${code}`;
        if (!found.length) return res.status(404).json({ error: "Order not found" });
        return res.status(409).json({ error: "This order isn't ready for pickup." });
      }
      await recordAction(sql, { actor: verifiedUser, role, action: "ORDER_HANDED_OVER", target: code, detail: { note } });
      return res.status(200).json({ ok: true, order_code: code });
    }
    if (req.method === "GET") {
      const role = await checkPrivileged();
      const profile = await getOrCreateProfile();
      if (DESK.includes(role)) {
        const rows = await sql`SELECT * FROM orders ORDER BY (status IN ('PENDING', 'SHIPPED')) DESC, created_at DESC LIMIT 100`;
        const orders = rows.map((o) => ({
          ...o,
          recipient_name: decryptPII(o.recipient_name),
          recipient_phone: decryptPII(o.recipient_phone),
          delivery_address: decryptPII(o.delivery_address)
        }));
        return res.status(200).json({ orders, role, profile });
      }
      const rows = await sql`SELECT id, order_code, pi_username, order_type, cmxgold_amount, item_label, fulfillment_mode, status, tracking_number, bar_serial, fulfillment_note, created_at FROM orders WHERE LOWER(pi_username) = ${uname} ORDER BY created_at DESC LIMIT 25`;
      return res.status(200).json({ orders: rows, role: "USER", profile });
    }

    if (req.method === "POST") {
      const {
        wallet_address, order_type, cmxgold_amount, item_label,
        fulfillment_mode, recipient_name, recipient_phone, delivery_address,
        tx_hash, payment_id
      } = req.body;
      const isSale = order_type === "SELL_GOLD";
      let safeType = ["BUY_GOLD", "SELL_GOLD", "PHYSICAL_CLAIM"].includes(order_type) ? order_type : "BUY_GOLD";
      let amt = Number(cmxgold_amount);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1000000) return res.status(400).json({ error: "Please check the gold amount." });
      const order_code = "CMX-" + Math.floor(100000 + Math.random() * 900000);

      const existing = await getOrCreateProfile();
      const currentLoyalty = Number(existing.loyalty_cmx || 0);

      // Anything that costs money needs a finished Pi payment that covers it, and a sell-back needs
      // the gold in the vault. Without that the order is still recorded but waits for a staff check.
      let verified = false;
      let deposit = null;
      if (isSale) {
        deposit = await claimDeposit(sql, { txHash: tx_hash, amount: amt, wallet: cleanText(wallet_address, 64), username: verifiedUser });
        verified = deposit.ok;
      }
      let price = null;
      let claimed = false;
      let paidItem = "";
      if (!isSale && pi.validId(payment_id)) {
        const found = await pi.getPayment(payment_id);
        if (found.ok && found.data.user_uid === session.uid) {
          if (pi.isSettled(found.data, session.uid)) {
            price = await quote(sql, found.data.metadata, verifiedUser, session.uid);
            paidItem = String(found.data.metadata?.item || "");
            verified = Boolean(price?.orderType) && pi.covers(found.data.amount, price.pi, rules.settleTolerance);
          }
          claimed = await claimPayment(sql, payment_id, "ORDER", verifiedUser, verified);
          if (!claimed) return res.status(409).json({ error: "This payment already has an order." });
        }
      }
      if (verified && price) {
        safeType = price.orderType;
        amt = price.cmx;
      }

      // A redemption needs the gold itself in the vault, not only the workmanship fee.
      let missingGold = false;
      if (verified && safeType === "PHYSICAL_CLAIM") {
        deposit = await claimDeposit(sql, { txHash: req.body.deposit_tx_hash, amount: amt, wallet: cleanText(wallet_address, 64), username: verifiedUser });
        missingGold = !deposit.ok;
        // Without the gold, the fee alone must not unlock a pickup PIN at a partner store.
        if (missingGold) await sql`UPDATE used_payments SET verified = FALSE WHERE payment_id = ${payment_id} AND purpose = ${"ORDER"}`;
      }
      const ready = verified && !missingGold;

      const actualRedeemed = verified && price ? round(Math.min(currentLoyalty, price.redeemCmx || 0), 4) : 0;
      // A paid order is described by what was paid for. Typed text can't use [ ], which marks our own notes.
      const typed = cleanText(item_label, 120).replace(/[\[\]]/g, "");
      let baseLabel = (verified && price?.label) || typed;
      if (isSale && verified) baseLabel = `${await payoutTag(amt)} ${typed}`;
      // Gold already sent to the wallet must not be sent again by hand.
      const sends = verified && claimed
        ? (await sql`SELECT purpose FROM used_payments WHERE payment_id = ${payment_id} AND purpose IN ('GOLD', 'SENT')`).map((r) => r.purpose)
        : [];
      if (sends.includes("GOLD") && !sends.includes("SENT")) baseLabel = `[Check wallet first] ${baseLabel}`;
      const finalLabel = actualRedeemed > 0
        ? cleanText(`${baseLabel} [-${actualRedeemed.toFixed(4)} CMX Loyalty]`, 120)
        : cleanText(baseLabel, 120);
      const status = !ready ? "AWAITING_PAYMENT_CHECK" : sends.includes("SENT") ? "COMPLETED" : "PENDING";

      try {
        await sql`
          INSERT INTO orders (order_code, pi_username, wallet_address, order_type, cmxgold_amount, item_label, fulfillment_mode, recipient_name, recipient_phone, delivery_address, tx_hash, status)
          VALUES (
            ${order_code},
            ${verifiedUser},
            ${cleanText(wallet_address, 64) || "PI_VERIFIED_WALLET"},
            ${safeType},
            ${amt},
            ${missingGold ? "[Gold not received] " + finalLabel : finalLabel},
            ${(verified && price?.mode) || cleanText(fulfillment_mode, 40)},
            ${encryptPII(recipient_name)},
            ${encryptPII(recipient_phone)},
            ${encryptPII(delivery_address)},
            ${cleanText(tx_hash, 80) || "PENDING"},
            ${status}
          )
        `;
      } catch (err) {
        if (claimed) await releasePayment(sql, payment_id, "ORDER");
        if (deposit?.ok) await releaseDeposit(sql, deposit.hash);
        throw err;
      }

      const bought = verified && safeType === "BUY_GOLD";
      const holder = bought && (await isHolder(sql, session.uid));
      const earnedRebate = bought ? rebateCmx(amt, holder ? rules.holderRewardTimes : 1) : 0;
      const addedGrams = bought ? round(amt * rules.gramsPerCmx, 3) : 0;
      let nextLoyalty = currentLoyalty;
      let nextTier = computeTier(Number(existing.total_grams || 0));

      if (verified) {
        // Added to the saved balance, so two orders arriving together can't overwrite each other.
        const saved = await sql`
          UPDATE pioneer_profiles
          SET loyalty_cmx = GREATEST(0, loyalty_cmx - ${actualRedeemed} + ${earnedRebate}),
              total_orders = total_orders + 1,
              total_grams = total_grams + ${addedGrams},
              updated_at = NOW()
          WHERE pi_username = ${verifiedUser}
          RETURNING loyalty_cmx, total_grams
        `;
        nextLoyalty = round(Number(saved[0]?.loyalty_cmx || 0), 4);
        nextTier = computeTier(Number(saved[0]?.total_grams || 0));
        await sql`UPDATE pioneer_profiles SET tier = ${nextTier} WHERE pi_username = ${verifiedUser}`;
      }

      // A partner-store piece is reserved here, so closing the app can't lose the sale.
      let storeOrder;
      let storeError;
      if (ready && claimed && paidItem) {
        try {
          const [listed] = await sql`SELECT vendor_id FROM catalog_items WHERE id = ${paidItem}`;
          if (listed?.vendor_id) {
            const out = await createStoreOrder(sql, { paymentId: payment_id, itemId: paidItem, session });
            if (out.status === 200) storeOrder = out.body;
            else storeError = out.body.error;
          }
        } catch (err) {
          console.error("store order", payment_id, err);
          storeError = "Your piece isn't reserved yet. Please contact the store.";
        }
      }

      return res.status(200).json({
        store_order: storeOrder,
        store_error: storeError,
        status: ready ? "created" : "held",
        order_code,
        loyalty_redeemed: actualRedeemed,
        loyalty_earned: earnedRebate,
        loyalty_total: nextLoyalty,
        tier: nextTier
      });
    }

    if (req.method === "PATCH") {
      const role = await checkPrivileged();
      if (!DESK.includes(role)) return res.status(403).json({ error: "Team access only" });
      const id = Number(req.body?.id);
      const allowedStatuses = ["PENDING", "COMPLETED", "SHIPPED", "CANCELLED"];
      const safeStatus = allowedStatuses.includes(req.body?.status) ? req.body.status : null;
      if (!Number.isInteger(id) || !safeStatus) return res.status(400).json({ error: "Invalid status update" });

      const existingRows = await sql`SELECT order_code, order_type, cmxgold_amount, status FROM orders WHERE id = ${id}`;
      if (!existingRows.length) return res.status(404).json({ error: "Order not found" });
      const prevOrder = existingRows[0];
      const moving = safeStatus !== prevOrder.status;
      if (moving && !(NEXT[prevOrder.status] || []).includes(safeStatus)) return res.status(409).json({ error: "This order can't be changed that way." });
      if (moving && prevOrder.status === "AWAITING_PAYMENT_CHECK" && safeStatus === "PENDING" && role !== "OWNER") {
        return res.status(403).json({ error: "Only the owner can approve a payment." });
      }

      const trackingNumber = cleanText(req.body?.tracking_number, 80);
      const barSerial = cleanText(req.body?.bar_serial, 80);
      const fulfillmentNote = cleanText(req.body?.fulfillment_note, 240);
      const changed = await sql`
        UPDATE orders
        SET status = ${safeStatus},
            tracking_number = CASE WHEN ${trackingNumber} <> '' THEN ${trackingNumber} ELSE COALESCE(tracking_number, '') END,
            bar_serial = CASE WHEN ${barSerial} <> '' THEN ${barSerial} ELSE COALESCE(bar_serial, '') END,
            fulfillment_note = CASE WHEN ${fulfillmentNote} <> '' THEN ${fulfillmentNote} ELSE COALESCE(fulfillment_note, '') END
        WHERE id = ${id} AND status = ${prevOrder.status}
        RETURNING id
      `;
      if (!changed.length) return res.status(409).json({ error: "This order has changed. Please refresh and try again." });
      await recordAction(sql, { actor: verifiedUser, role, action: "ORDER_STATUS", target: prevOrder.order_code, detail: { from: prevOrder.status, to: safeStatus, trackingNumber, barSerial } });

      let vaultDeductedGrams = 0;
      if (prevOrder.order_type === "PHYSICAL_CLAIM" && prevOrder.status !== "COMPLETED" && safeStatus === "COMPLETED") {
        const claimCmx = Number(prevOrder.cmxgold_amount);
        const claimGrams = Number((claimCmx * 0.01).toFixed(3));
        const activeBars = await sql`SELECT id, grams, tokens_issued FROM vault_bars WHERE grams >= ${claimGrams} ORDER BY id ASC LIMIT 1`;
        if (activeBars.length) {
          const bar = activeBars[0];
          await sql`
            UPDATE vault_bars
            SET grams = GREATEST(0, grams - ${claimGrams}),
                tokens_issued = GREATEST(0, tokens_issued - ${claimCmx})
            WHERE id = ${bar.id}
          `;
          vaultDeductedGrams = claimGrams;
        }
      }

      return res.status(200).json({ status: "updated", vaultDeductedGrams });
    }
  } catch (err) {
    console.error("orders", err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
