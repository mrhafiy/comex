const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText, encryptPII, decryptPII } = require("./_auth");

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ orders: [] });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME).toLowerCase();

  try {
    const verifiedUser = await verifyPiUser(req);
    if (!verifiedUser) return res.status(401).json({ error: "Valid Pi session required" });
    const uname = verifiedUser.toLowerCase();

    const checkPrivileged = async () => {
      if (uname === OWNER) return "OWNER";
      const s = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname}`;
      return s.length ? s[0].role : "USER";
    };

    if (req.method === "GET") {
      const role = await checkPrivileged();
      if (role === "OWNER" || role === "STAFF") {
        const rows = await sql`SELECT * FROM orders ORDER BY created_at DESC LIMIT 50`;
        const orders = rows.map((o) => ({
          ...o,
          recipient_name: decryptPII(o.recipient_name),
          recipient_phone: decryptPII(o.recipient_phone),
          delivery_address: decryptPII(o.delivery_address)
        }));
        return res.status(200).json({ orders, role });
      }
      const rows = await sql`SELECT id, order_code, pi_username, order_type, cmxgold_amount, item_label, fulfillment_mode, status, created_at FROM orders WHERE LOWER(pi_username) = ${uname} ORDER BY created_at DESC LIMIT 25`;
      return res.status(200).json({ orders: rows, role: "USER" });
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
      return res.status(200).json({ status: "created", order_code });
    }

    if (req.method === "PATCH") {
      const role = await checkPrivileged();
      if (role !== "OWNER" && role !== "STAFF") return res.status(403).json({ error: "Staff or Owner access only" });
      const id = Number(req.body?.id);
      const allowedStatuses = ["PENDING", "COMPLETED", "SHIPPED", "CANCELLED"];
      const safeStatus = allowedStatuses.includes(req.body?.status) ? req.body.status : null;
      if (!Number.isInteger(id) || !safeStatus) return res.status(400).json({ error: "Invalid status update" });

      await sql`UPDATE orders SET status = ${safeStatus} WHERE id = ${id}`;
      return res.status(200).json({ status: "updated" });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
