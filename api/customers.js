const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText } = require("./_auth");

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ customers: [] });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  try {
    const verifiedUser = await verifyPiUser(req);
    if (!verifiedUser) return res.status(401).json({ error: "Valid Pi session required" });
    const uname = verifiedUser.toLowerCase();
    let isPriv = uname === OWNER;
    if (!isPriv) {
      const s = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname}`;
      isPriv = s.length > 0;
    }
    if (!isPriv) return res.status(403).json({ error: "Manager or Staff access only" });

    if (req.method === "GET") {
      const customers = await sql`
        SELECT pi_username, tier, loyalty_cmx, total_orders, total_grams, updated_at
        FROM pioneer_profiles
        ORDER BY total_grams DESC, total_orders DESC
        LIMIT 100
      `;
      return res.status(200).json({ customers });
    }

    if (req.method === "POST") {
      if (uname !== OWNER) {
        const m = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname} AND role = 'MANAGER'`;
        if (!m.length) return res.status(403).json({ error: "Owner or Manager required to grant VIP gifts" });
      }
      const targetUser = cleanText(req.body?.pi_username, 40).replace(/^@/, "");
      const bonusCmx = Number(req.body?.bonus_cmx || 0);
      const allowedTiers = ["MEMBER", "SILVER", "GOLD", "SOVEREIGN"];
      const newTier = allowedTiers.includes(req.body?.tier) ? req.body.tier : null;
      if (!targetUser) return res.status(400).json({ error: "Pioneer username required" });

      await sql`
        UPDATE pioneer_profiles
        SET loyalty_cmx = GREATEST(0, loyalty_cmx + ${bonusCmx}),
            tier = COALESCE(${newTier}, tier),
            updated_at = NOW()
        WHERE LOWER(pi_username) = LOWER(${targetUser})
      `;
      return res.status(200).json({ status: "updated" });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
