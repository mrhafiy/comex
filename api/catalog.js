const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText } = require("./_lib/auth");
const { recordAction } = require("./_lib/audit");

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ items: [] });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  try {

    if (req.method === "GET") {
      const rows = await sql`
        SELECT c.*, v.shop_name AS vendor_name, v.vendor_type, v.status AS vendor_status
        FROM catalog_items c
        LEFT JOIN vendors v ON v.id = c.vendor_id
        WHERE c.vendor_id IS NULL OR v.status = 'VERIFIED'
        ORDER BY c.updated_at DESC
      `;
      return res.status(200).json({ items: rows });
    }

    const verifiedUser = await verifyPiUser(req);
    if (!verifiedUser) return res.status(401).json({ error: "Valid Pi session required" });
    const uname = verifiedUser.toLowerCase();
    let callerRole = uname === OWNER ? "OWNER" : "USER";
    if (callerRole === "USER") {
      const s = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname}`;
      if (s.length) callerRole = s[0].role;
    }
    if (!["OWNER", "MANAGER", "STAFF"].includes(callerRole)) return res.status(403).json({ error: "Manager or Staff access only" });

    if (req.method === "POST") {
      const body = req.body || {};
      if (callerRole === "STAFF") {
        const tid = cleanText(body.id, 32).replace(/[^a-z0-9_-]/gi, "");
        const img = String(body.image_data || "").trim();
        if (!tid || !img) return res.status(403).json({ error: "Staff can only update photos on existing items." });
        if (!img.startsWith("https://") && !img.startsWith("data:image/") && !img.startsWith("/pieces/")) return res.status(400).json({ error: "Invalid image format" });
        if (img.length > 450000) return res.status(400).json({ error: "Photo too large (max 320KB)" });
        await sql`UPDATE catalog_items SET image_data = ${img}, updated_at = NOW() WHERE id = ${tid}`;
        return res.status(200).json({ status: "photo_updated", id: tid });
      }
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
      await recordAction(sql, { actor: uname, role: callerRole, action: "ITEM_SAVED", target: id, detail: { cmx, fee, isActive } });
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
      await recordAction(sql, { actor: uname, role: callerRole, action: "ITEM_DELETED", target: id });
      return res.status(200).json({ status: "deleted" });
    }
  } catch (err) {
    console.error("catalog", err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
