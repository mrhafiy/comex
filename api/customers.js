const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText } = require("./_lib/auth");
const { recordAction } = require("./_lib/audit");
const { rules } = require("./_lib/money");

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ customers: [] });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  try {
    const verifiedUser = await verifyPiUser(req);
    if (!verifiedUser) return res.status(401).json({ error: "Valid Pi session required" });
    const uname = verifiedUser.toLowerCase();

    if (req.method === "GET" && req.query?.me === "1") {
      await sql`INSERT INTO pioneer_profiles (pi_username) VALUES (${verifiedUser}) ON CONFLICT (pi_username) DO NOTHING`;
      const rows = await sql`
        SELECT pi_username, tier, loyalty_cmx, total_orders, total_grams,
               wallet_pubkey, full_name, phone, shipping_address, crm_tags, updated_at
        FROM pioneer_profiles WHERE LOWER(pi_username) = ${uname} LIMIT 1
      `;
      return res.status(200).json({ profile: rows[0] || null });
    }

    if (req.method === "PUT") {
      // A field that is not sent keeps its saved value (sign-in only sends the wallet).
      const sent = (v, max) => (v === undefined || v === null ? null : cleanText(v, max));
      const fullName = sent(req.body?.full_name, 80);
      const phone = sent(req.body?.phone, 32);
      const shippingAddress = sent(req.body?.shipping_address, 260);
      const rawWallet = cleanText(req.body?.wallet_pubkey, 64).toUpperCase();
      const walletPubkey = /^G[A-Z2-7]{55}$/.test(rawWallet) ? rawWallet : "";
      await sql`
        INSERT INTO pioneer_profiles (pi_username, full_name, phone, shipping_address, wallet_pubkey, updated_at)
        VALUES (${verifiedUser}, COALESCE(${fullName}, ''), COALESCE(${phone}, ''), COALESCE(${shippingAddress}, ''), ${walletPubkey}, NOW())
        ON CONFLICT (pi_username) DO UPDATE SET
          full_name = COALESCE(${fullName}, pioneer_profiles.full_name),
          phone = COALESCE(${phone}, pioneer_profiles.phone),
          shipping_address = COALESCE(${shippingAddress}, pioneer_profiles.shipping_address),
          wallet_pubkey = CASE WHEN EXCLUDED.wallet_pubkey <> '' THEN EXCLUDED.wallet_pubkey ELSE pioneer_profiles.wallet_pubkey END,
          updated_at = NOW()
      `;
      const updated = await sql`
        SELECT pi_username, tier, loyalty_cmx, total_orders, total_grams,
               wallet_pubkey, full_name, phone, shipping_address, crm_tags, updated_at
        FROM pioneer_profiles WHERE LOWER(pi_username) = ${uname} LIMIT 1
      `;
      return res.status(200).json({ ok: true, profile: updated[0] });
    }

    let isPriv = uname === OWNER;
    if (!isPriv) {
      const s = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname}`;
      isPriv = s.length > 0;
    }
    if (!isPriv) return res.status(403).json({ error: "Manager or Staff access only" });

    if (req.method === "GET") {
      const customers = await sql`
        SELECT p.pi_username, p.tier, p.loyalty_cmx, p.total_orders, p.total_grams,
               p.wallet_pubkey, p.full_name, p.phone, p.shipping_address,
               p.crm_tags, p.crm_notes, p.updated_at,
               COALESCE(
                 (SELECT json_agg(g.token_id ORDER BY g.token_id)
                  FROM genesis_mints g
                  WHERE g.wallet_pubkey <> '' AND g.wallet_pubkey = p.wallet_pubkey),
                 '[]'::json
               ) AS genesis_tokens
        FROM pioneer_profiles p
        ORDER BY p.total_grams DESC, p.total_orders DESC
        LIMIT 150
      `;
      const mintStats = await sql`SELECT COUNT(*)::int AS minted_count FROM genesis_mints`;
      return res.status(200).json({ customers, genesisMintedCount: mintStats[0]?.minted_count || 0 });
    }

    if (req.method === "POST") {
      const targetUser = cleanText(req.body?.pi_username, 40).replace(/^@/, "");
      if (!targetUser) return res.status(400).json({ error: "Pioneer username required" });
      const bonusCmx = Number(req.body?.bonus_cmx || 0);
      const allowedTiers = ["MEMBER", "SILVER", "GOLD", "SOVEREIGN"];
      const newTier = allowedTiers.includes(req.body?.tier) ? req.body.tier : null;
      const crmNotes = typeof req.body?.crm_notes === "string" ? cleanText(req.body.crm_notes, 300) : null;
      const crmTags = typeof req.body?.crm_tags === "string" ? cleanText(req.body.crm_tags, 100) : null;

      if (!Number.isFinite(bonusCmx)) return res.status(400).json({ error: "Please check the reward amount." });
      if (bonusCmx !== 0 && uname !== OWNER) {
        if (Math.abs(bonusCmx) > rules.maxBonusCmx) return res.status(400).json({ error: `You can give up to ${rules.maxBonusCmx} CMX at a time.` });
        if (targetUser.toLowerCase() === uname) return res.status(403).json({ error: "You can't give rewards to yourself." });
      }
      if ((bonusCmx !== 0 || newTier) && uname !== OWNER) {
        const m = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname} AND role = 'MANAGER'`;
        if (!m.length) return res.status(403).json({ error: "Owner or Manager required for tier/bonus changes" });
      }

      await sql`
        UPDATE pioneer_profiles
        SET loyalty_cmx = GREATEST(0, loyalty_cmx + ${bonusCmx}),
            tier = COALESCE(${newTier}, tier),
            crm_notes = COALESCE(${crmNotes}, crm_notes),
            crm_tags = COALESCE(${crmTags}, crm_tags),
            updated_at = NOW()
        WHERE LOWER(pi_username) = LOWER(${targetUser})
      `;
      await recordAction(sql, { actor: uname, role: uname === OWNER ? "OWNER" : "STAFF", action: "CUSTOMER_UPDATED", target: targetUser, detail: { bonusCmx, newTier } });
      return res.status(200).json({ status: "updated" });
    }
  } catch (err) {
    console.error("customers", err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
