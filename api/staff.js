const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText } = require("./_auth");

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ role: "USER", staff: [] });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  try {
    const verifiedUser = await verifyPiUser(req);
    if (!verifiedUser) return res.status(401).json({ error: "Valid Pi session required" });
    const uname = verifiedUser.toLowerCase();

    let callerRole = uname === OWNER ? "OWNER" : "USER";
    if (callerRole === "USER") {
      const rows = await sql`SELECT role FROM shop_staff WHERE LOWER(pi_username) = ${uname}`;
      if (rows.length) callerRole = rows[0].role;
    }

    if (req.method === "GET") {
      if (callerRole === "OWNER" || callerRole === "MANAGER") {
        const staff = await sql`SELECT * FROM shop_staff ORDER BY CASE WHEN role = 'MANAGER' THEN 1 ELSE 2 END, created_at DESC`;
        return res.status(200).json({ role: callerRole, staff });
      }
      return res.status(200).json({ role: callerRole, staff: [] });
    }

    if (callerRole !== "OWNER" && callerRole !== "MANAGER") {
      return res.status(403).json({ error: "Owner or Manager access required" });
    }

    if (req.method === "POST") {
      const target = cleanText(req.body?.pi_username, 40).replace(/^@/, "");
      if (!target || target.toLowerCase() === OWNER) return res.status(400).json({ error: "Enter a valid Pi username" });
      const requestedRole = req.body?.role === "MANAGER" ? "MANAGER" : "STAFF";
      if (callerRole === "MANAGER" && requestedRole !== "STAFF") {
        return res.status(403).json({ error: "Only Owner can appoint Managers" });
      }
      await sql`
        INSERT INTO shop_staff (pi_username, role, added_by)
        VALUES (${target}, ${requestedRole}, ${verifiedUser})
        ON CONFLICT (pi_username) DO UPDATE SET role = ${requestedRole}, added_by = ${verifiedUser}
      `;
      return res.status(200).json({ status: "saved", role: requestedRole });
    }

    if (req.method === "DELETE") {
      const id = Number(req.body?.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid ID" });
      if (callerRole === "MANAGER") {
        const targetRow = await sql`SELECT role FROM shop_staff WHERE id = ${id}`;
        if (!targetRow.length || targetRow[0].role !== "STAFF") {
          return res.status(403).json({ error: "Managers can only remove Staff accounts" });
        }
      }
      await sql`DELETE FROM shop_staff WHERE id = ${id}`;
      return res.status(200).json({ status: "removed" });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
