const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText } = require("./_auth");

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ items: [] });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  try {
    await sql`
      CREATE TABLE IF NOT EXISTS catalog_items (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        purity TEXT NOT NULL DEFAULT '916 (22K)',
        category TEXT NOT NULL DEFAULT 'JEWELLERY',
        style TEXT NOT NULL DEFAULT 'RING',
        cmx INTEGER NOT NULL DEFAULT 100,
        grams NUMERIC(10,3) NOT NULL DEFAULT 1.0,
        fee NUMERIC(10,2) NOT NULL DEFAULT 25,
        badge TEXT NOT NULL DEFAULT '916 GOLD',
        description TEXT NOT NULL DEFAULT '',
        image_data TEXT DEFAULT '',
        is_active BOOLEAN NOT NULL DEFAULT TRUE,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `;

    if (req.method === "GET") {
      const rows = await sql`SELECT * FROM catalog_items ORDER BY updated_at DESC`;
      return res.status(200).json({ items: rows });
    }

    const verifiedUser = await verifyPiUser(req);
    if (!verifiedUser) return res.status(401).json({ error: "Valid Pi session required" });
    const uname = verifiedUser.toLowerCase();
    let isPriv = uname === OWNER;
    if (!isPriv) {
      const s = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname} AND role IN ('MANAGER', 'STAFF')`;
      isPriv = s.length > 0;
    }
    if (!isPriv) return res.status(403).json({ error: "Manager or Staff access only" });

    if (req.method === "POST") {
      const body = req.body || {};
      const id = cleanText(body.id, 32).replace(/[^a-z0-9_-]/gi, "") || ("item_" + Date.now().toString(36));
      const name = cleanText(body.name, 80);
      if (!name) return res.status(400).json({ error: "Product name required" });

      const purity = body.purity === "999 (24K)" ? "999 (24K)" : "916 (22K)";
      const category = body.category === "BULLION" ? "BULLION" : "JEWELLERY";
      const allowedStyles = ["WAFER", "INGOT", "CHARM", "RING", "BRACELET"];
      const style = allowedStyles.includes(body.style) ? body.style : "RING";
      const grams = Math.max(0.1, Number(body.grams) || 1);
      const cmx = Math.max(10, Math.round(grams * 100));
      const fee = Math.max(0, Number(body.fee) || 0);
      const badge = cleanText(body.badge, 24) || "916 ARTISAN";
      const description = cleanText(body.description, 180);
      const imageData = String(body.image_data || "").trim();
      const isActive = body.is_active !== false;

      if (imageData && !imageData.startsWith("https://") && !imageData.startsWith("data:image/") && !imageData.startsWith("/pieces/")) {
        return res.status(400).json({ error: "Invalid image format" });
      }
      if (imageData.length > 450000) {
        return res.status(400).json({ error: "Photo too large (max 320KB)" });
      }

      await sql`
        INSERT INTO catalog_items (id, name, purity, category, style, cmx, grams, fee, badge, description, image_data, is_active, updated_at)
        VALUES (${id}, ${name}, ${purity}, ${category}, ${style}, ${cmx}, ${grams}, ${fee}, ${badge}, ${description}, ${imageData}, ${isActive}, NOW())
        ON CONFLICT (id) DO UPDATE SET
          name = ${name},
          purity = ${purity},
          category = ${category},
          style = ${style},
          cmx = ${cmx},
          grams = ${grams},
          fee = ${fee},
          badge = ${badge},
          description = ${description},
          image_data = CASE WHEN ${imageData} = '' THEN catalog_items.image_data ELSE ${imageData} END,
          is_active = ${isActive},
          updated_at = NOW()
      `;
      return res.status(200).json({ status: "saved", id });
    }

    if (req.method === "DELETE") {
      if (uname !== OWNER) {
        const m = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname} AND role = 'MANAGER'`;
        if (!m.length) return res.status(403).json({ error: "Owner or Manager required to delete pieces" });
      }
      const id = cleanText(req.body?.id, 32).replace(/[^a-z0-9_-]/gi, "");
      if (!id) return res.status(400).json({ error: "Invalid ID" });
      await sql`DELETE FROM catalog_items WHERE id = ${id}`;
      return res.status(200).json({ status: "deleted" });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
