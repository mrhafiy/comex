const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText, encryptPII, decryptPII } = require("./_auth");

function computeTier(grams) {
  if (grams >= 20) return "SOVEREIGN";
  if (grams >= 5) return "GOLD";
  if (grams >= 1) return "SILVER";
  return "MEMBER";
}

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ orders: [], profile: null });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  try {
    const verifiedUser = await verifyPiUser(req);
    if (!verifiedUser) return res.status(401).json({ error: "Valid Pi session required" });
    const uname = verifiedUser.toLowerCase();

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
      if (role !== "OWNER" && role !== "STAFF") return res.status(403).json({ error: "Staff or Owner access only" });
      const targetUser = cleanText(req.body?.pi_username, 64).replace(/^@/, "");
      const bonusCmx = Math.max(0, Number(req.body?.bonus_cmx || 0.25));
      if (!targetUser) return res.status(400).json({ error: "pi_username required" });
      await sql`INSERT INTO pioneer_profiles (pi_username, loyalty_cmx, updated_at) VALUES (${targetUser}, ${bonusCmx}, NOW()) ON CONFLICT (pi_username) DO UPDATE SET loyalty_cmx = pioneer_profiles.loyalty_cmx + ${bonusCmx}, updated_at = NOW()`;
      return res.status(200).json({ ok: true, pi_username: targetUser, bonus_cmx: bonusCmx });
    }
    if (req.method === "POST" && req.body?.action === "fulfill_order") {
      const role = await checkPrivileged();
      if (role !== "OWNER" && role !== "STAFF") return res.status(403).json({ error: "Staff or Owner access only" });
      const code = cleanText(req.body?.order_code, 64);
      const note = cleanText(req.body?.fulfillment_note, 240);
      if (!code) return res.status(400).json({ error: "order_code required" });
      const rows = await sql`UPDATE orders SET status = 'COMPLETED', fulfillment_note = ${note} WHERE order_code = ${code} RETURNING order_code`;
      if (!rows.length) return res.status(404).json({ error: "Order not found" });
      return res.status(200).json({ ok: true, order_code: code });
    }
    if (req.method === "GET") {
      const role = await checkPrivileged();
      const profile = await getOrCreateProfile();
      if (role === "OWNER" || role === "STAFF") {
        const rows = await sql`SELECT * FROM orders ORDER BY created_at DESC LIMIT 50`;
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
        tx_hash, redeem_loyalty_cmx
      } = req.body;
      const amt = Number(cmxgold_amount);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1000000) return res.status(400).json({ error: "Invalid gold quantity" });
      const allowedTypes = ["BUY_GOLD", "SELL_GOLD", "PHYSICAL_CLAIM"];
      const safeType = allowedTypes.includes(order_type) ? order_type : "BUY_GOLD";
      const order_code = "CMX-" + Math.floor(100000 + Math.random() * 900000);

      const existing = await getOrCreateProfile();
      const currentLoyalty = Number(existing.loyalty_cmx || 0);
      const reqRedeem = Math.max(0, Number(redeem_loyalty_cmx) || 0);
      const actualRedeemed = Number(Math.min(currentLoyalty, reqRedeem).toFixed(4));
      const baseLabel = cleanText(item_label, 120);
      const finalLabel = actualRedeemed > 0
        ? cleanText(`${baseLabel} [-${actualRedeemed.toFixed(4)} CMX Loyalty]`, 120)
        : baseLabel;

      await sql`
        INSERT INTO orders (order_code, pi_username, wallet_address, order_type, cmxgold_amount, item_label, fulfillment_mode, recipient_name, recipient_phone, delivery_address, tx_hash)
        VALUES (
          ${order_code},
          ${verifiedUser},
          ${cleanText(wallet_address, 64) || "PI_VERIFIED_WALLET"},
          ${safeType},
          ${amt},
          ${finalLabel},
          ${cleanText(fulfillment_mode, 40)},
          ${encryptPII(recipient_name)},
          ${encryptPII(recipient_phone)},
          ${encryptPII(delivery_address)},
          ${cleanText(tx_hash, 80) || "PENDING"}
        )
      `;

      const earnedRebate = safeType === "BUY_GOLD" ? Math.max(0.0005, Number((amt * 0.0025).toFixed(4))) : 0;
      const addedGrams = safeType === "BUY_GOLD" ? Number((amt * 0.01).toFixed(3)) : 0;
      const nextGrams = Number((Number(existing.total_grams || 0) + addedGrams).toFixed(3));
      const nextLoyalty = Number(Math.max(0, currentLoyalty - actualRedeemed + earnedRebate).toFixed(4));
      const nextTier = computeTier(nextGrams);

      await sql`
        UPDATE pioneer_profiles
        SET loyalty_cmx = ${nextLoyalty},
            total_orders = total_orders + 1,
            total_grams = ${nextGrams},
            tier = ${nextTier},
            updated_at = NOW()
        WHERE pi_username = ${verifiedUser}
      `;

      return res.status(200).json({
        status: "created",
        order_code,
        loyalty_redeemed: actualRedeemed,
        loyalty_earned: earnedRebate,
        loyalty_total: nextLoyalty,
        tier: nextTier
      });
    }

    if (req.method === "PATCH") {
      const role = await checkPrivileged();
      if (role !== "OWNER" && role !== "STAFF") return res.status(403).json({ error: "Staff or Owner access only" });
      const id = Number(req.body?.id);
      const allowedStatuses = ["PENDING", "COMPLETED", "SHIPPED", "CANCELLED"];
      const safeStatus = allowedStatuses.includes(req.body?.status) ? req.body.status : null;
      if (!Number.isInteger(id) || !safeStatus) return res.status(400).json({ error: "Invalid status update" });

      const existingRows = await sql`SELECT order_type, cmxgold_amount, status FROM orders WHERE id = ${id}`;
      if (!existingRows.length) return res.status(404).json({ error: "Order not found" });
      const prevOrder = existingRows[0];

      const trackingNumber = cleanText(req.body?.tracking_number, 80);
      const barSerial = cleanText(req.body?.bar_serial, 80);
      const fulfillmentNote = cleanText(req.body?.fulfillment_note, 240);
      await sql`
        UPDATE orders
        SET status = ${safeStatus},
            tracking_number = CASE WHEN ${trackingNumber} <> '' THEN ${trackingNumber} ELSE COALESCE(tracking_number, '') END,
            bar_serial = CASE WHEN ${barSerial} <> '' THEN ${barSerial} ELSE COALESCE(bar_serial, '') END,
            fulfillment_note = CASE WHEN ${fulfillmentNote} <> '' THEN ${fulfillmentNote} ELSE COALESCE(fulfillment_note, '') END
        WHERE id = ${id}
      `;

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
    return res.status(500).json({ error: err.message });
  }
};
