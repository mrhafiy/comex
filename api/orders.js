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

    await sql`
      CREATE TABLE IF NOT EXISTS pioneer_profiles (
        pi_username TEXT PRIMARY KEY,
        tier TEXT DEFAULT 'MEMBER',
        loyalty_cmx NUMERIC(14,4) DEFAULT 0,
        total_orders INTEGER DEFAULT 0,
        total_grams NUMERIC(12,3) DEFAULT 0,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `;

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
      const rows = await sql`SELECT id, order_code, pi_username, order_type, cmxgold_amount, item_label, fulfillment_mode, status, created_at FROM orders WHERE LOWER(pi_username) = ${uname} ORDER BY created_at DESC LIMIT 25`;
      return res.status(200).json({ orders: rows, role: "USER", profile });
    }

    if (req.method === "POST") {
      const { wallet_address, order_type, cmxgold_amount, item_label, fulfillment_mode, recipient_name, recipient_phone, delivery_address, tx_hash } = req.body;
      const amt = Number(cmxgold_amount);
      if (!Number.isFinite(amt) || amt <= 0 || amt > 1000000) return res.status(400).json({ error: "Invalid gold quantity" });
      const allowedTypes = ["BUY_GOLD", "SELL_GOLD", "PHYSICAL_CLAIM"];
      const safeType = allowedTypes.includes(order_type) ? order_type : "BUY_GOLD";
      const order_code = "CMX-" + Math.floor(100000 + Math.random() * 900000);

      await sql`
        INSERT INTO orders (order_code, pi_username, wallet_address, order_type, cmxgold_amount, item_label, fulfillment_mode, recipient_name, recipient_phone, delivery_address, tx_hash)
        VALUES (
          ${order_code},
          ${verifiedUser},
          ${cleanText(wallet_address, 64) || "PI_VERIFIED_WALLET"},
          ${safeType},
          ${amt},
          ${cleanText(item_label, 120)},
          ${cleanText(fulfillment_mode, 40)},
          ${encryptPII(recipient_name)},
          ${encryptPII(recipient_phone)},
          ${encryptPII(delivery_address)},
          ${cleanText(tx_hash, 80) || "PENDING"}
        )
      `;

      // Award 0.25% calculated CMXGOLD loyalty rebate on gold & boutique purchases
      const existing = await getOrCreateProfile();
      const earnedRebate = safeType === "BUY_GOLD" ? Math.max(0.0005, Number((amt * 0.0025).toFixed(4))) : 0;
      const addedGrams = safeType === "BUY_GOLD" ? Number((amt * 0.01).toFixed(3)) : 0;
      const nextGrams = Number((Number(existing.total_grams || 0) + addedGrams).toFixed(3));
      const nextLoyalty = Number((Number(existing.loyalty_cmx || 0) + earnedRebate).toFixed(4));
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

      await sql`UPDATE orders SET status = ${safeStatus} WHERE id = ${id}`;

      // Deduct physical grams from Vault once when a PHYSICAL_CLAIM is marked COMPLETED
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
