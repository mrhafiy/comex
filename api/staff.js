const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText } = require("./_auth");

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ role: "USER", staff: [] });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME).toLowerCase();

  try {
    const verifiedUser = await verifyPiUser(req);
    if (!verifiedUser) return res.status(401).json({ error: "Valid Pi session required" });
    const uname = verifiedUser.toLowerCase();

    if (req.method === "GET") {
      if (uname === OWNER) {
        const staff = await sql`SELECT * FROM shop_staff ORDER BY created_at DESC`;
        return res.status(200).json({ role: "OWNER", staff });
      }
      const rows = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname}`;
      return res.status(200).json({ role: rows.length ? rows[0].role : "USER", staff: [] });
    }

    if (uname !== OWNER) return res.status(403).json({ error: "Owner access only" });

    if (req.method === "POST") {
      const target = cleanText(req.body?.pi_username, 40).replace(/^@/, "");
      if (!target) return res.status(400).json({ error: "Enter a valid Pi username" });
      await sql`
        INSERT INTO shop_staff (pi_username, role, added_by)
        VALUES (${target}, 'STAFF', ${verifiedUser})
        ON CONFLICT (pi_username) DO NOTHING
      `;
      return res.status(200).json({ status: "added" });
    }

    if (req.method === "DELETE") {
      const id = Number(req.body?.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid ID" });
      await sql`DELETE FROM shop_staff WHERE id = ${id}`;
      return res.status(200).json({ status: "removed" });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
