const { neon } = require("@neondatabase/serverless");
const { verifyPiSession, cleanText } = require("./_auth");
let schemaReady = false;

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ role: "USER", isAccountant: false, staff: [], payouts: [] });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  try {
    if (!schemaReady) {
      await sql`ALTER TABLE shop_staff ADD COLUMN IF NOT EXISTS is_accountant BOOLEAN DEFAULT FALSE`;
    await sql`ALTER TABLE shop_staff ADD COLUMN IF NOT EXISTS salary_pi NUMERIC(14,4) DEFAULT 0`;
    await sql`ALTER TABLE shop_staff ADD COLUMN IF NOT EXISTS profit_share_pct NUMERIC(5,2) DEFAULT 0`;
    await sql`ALTER TABLE shop_staff ADD COLUMN IF NOT EXISTS total_paid_pi NUMERIC(14,4) DEFAULT 0`;
    await sql`ALTER TABLE shop_staff ADD COLUMN IF NOT EXISTS pi_uid TEXT`;
    await sql`CREATE TABLE IF NOT EXISTS staff_payouts (
      id SERIAL PRIMARY KEY,
      staff_id INT,
      pi_username TEXT NOT NULL,
      payout_type TEXT NOT NULL,
      amount_pi NUMERIC(14,4) NOT NULL,
      payment_id TEXT,
      txid TEXT,
      status TEXT DEFAULT 'COMPLETED',
      note TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW()
    )`;
      schemaReady = true;
    }
    const session = await verifyPiSession(req);
    if (!session) return res.status(401).json({ error: "Valid Pi session required" });
    const verifiedUser = session.username;
    const uname = verifiedUser.toLowerCase();

    let callerRole = uname === OWNER ? "OWNER" : "USER";
    let isAccountant = uname === OWNER;
    if (callerRole === "USER") {
      const rows = await sql`SELECT id, role, is_accountant, pi_uid FROM shop_staff WHERE LOWER(pi_username) = ${uname} LIMIT 1`;
      if (rows.length) {
        callerRole = rows[0].role;
        isAccountant = callerRole === "ACCOUNTANT" || Boolean(rows[0].is_accountant);
        if (session.uid && !rows[0].pi_uid) await sql`UPDATE shop_staff SET pi_uid = ${session.uid} WHERE id = ${rows[0].id}`;
      }
    }

    if (req.method === "GET") {
      if (callerRole === "OWNER" || callerRole === "MANAGER" || isAccountant) {
        const staff = await sql`SELECT * FROM shop_staff ORDER BY CASE WHEN role = 'MANAGER' THEN 1 WHEN role = 'ACCOUNTANT' THEN 2 ELSE 3 END, created_at DESC`;
        const payouts = (callerRole === "OWNER" || isAccountant) ? await sql`SELECT * FROM staff_payouts ORDER BY created_at DESC LIMIT 25` : [];
        return res.status(200).json({ role: callerRole, isAccountant, staff, payouts });
      }
      return res.status(200).json({ role: callerRole, isAccountant: false, staff: [], payouts: [] });
    }

    if (req.method === "POST") {
      if (req.body?.action === "PAY_PI") {
        if (callerRole !== "OWNER" && !isAccountant) return res.status(403).json({ error: "Owner or Accountant required for Pi payroll" });
        const staffId = Number(req.body?.staff_id);
        const amountPi = Number(req.body?.amount_pi);
        const payoutType = req.body?.payout_type === "PROFIT_SHARE" ? "PROFIT_SHARE" : "SALARY";
        const note = cleanText(req.body?.note, 140) || `${payoutType} payout`;
        if (!Number.isInteger(staffId) || !Number.isFinite(amountPi) || amountPi <= 0 || amountPi > 50000) return res.status(400).json({ error: "Invalid Pi payout amount" });

        const targetRows = await sql`SELECT * FROM shop_staff WHERE id = ${staffId} LIMIT 1`;
        if (!targetRows.length) return res.status(404).json({ error: "Team member not found" });
        const member = targetRows[0];
        if (!member.pi_uid) return res.status(400).json({ error: `@${member.pi_username} has not logged in yet to link their Pi Wallet UID.` });

        let txHash = "LEDGER_RECORDED";
        const PI_API_BASE = "https://api." + "minepi" + ".com/v2/payments";
        if (process.env.PI_API_KEY) {
          const createRes = await fetch(PI_API_BASE, {
            method: "POST",
            headers: { Authorization: `Key ${process.env.PI_API_KEY}`, "Content-Type": "application/json" },
            body: JSON.stringify({ payment: { amount: Number(amountPi.toFixed(4)), memo: `COMEX ${payoutType}: @${member.pi_username}`, metadata: { type: payoutType, staff_id: staffId, approved_by: verifiedUser }, uid: member.pi_uid } })
          });
          const created = await createRes.json();
          if (!createRes.ok || !created?.identifier) return res.status(502).json({ error: created?.message || "Pi A2U payment failed" });
          txHash = created.identifier;
        }
        await sql`UPDATE shop_staff SET total_paid_pi = COALESCE(total_paid_pi, 0) + ${amountPi}, last_paid_at = NOW() WHERE id = ${staffId}`;
        await sql`INSERT INTO staff_payouts (staff_id, pi_username, payout_type, amount_pi, tx_hash, paid_by, note) VALUES (${staffId}, ${member.pi_username}, ${payoutType}, ${amountPi}, ${txHash}, ${verifiedUser}, ${note})`;
        return res.status(200).json({ status: "paid", txHash, amountPi });
      }

      if (callerRole !== "OWNER" && callerRole !== "MANAGER") return res.status(403).json({ error: "Owner or Manager access required" });
      const target = cleanText(req.body?.pi_username, 40).replace(/^@/, "");
      if (!target || target.toLowerCase() === OWNER) return res.status(400).json({ error: "Enter a valid Pi username" });
      const requestedRole = ["STAFF", "MANAGER", "ACCOUNTANT"].includes(req.body?.role) ? req.body.role : "STAFF";
      if (callerRole === "MANAGER" && requestedRole !== "STAFF") return res.status(403).json({ error: "Only Owner can appoint Managers or Accountants" });

      const isAccFlag = requestedRole === "ACCOUNTANT" || Boolean(req.body?.is_accountant && callerRole === "OWNER");
      const sharePct = callerRole === "OWNER" ? Math.min(50, Math.max(0, Number(req.body?.profit_share_pct) || 0)) : 0;
      const salaryPi = (callerRole === "OWNER" || isAccountant) ? Math.max(0, Number(req.body?.salary_pi) || 0) : 0;

      await sql`INSERT INTO shop_staff (pi_username, role, is_accountant, profit_share_pct, salary_pi, added_by) VALUES (${target}, ${requestedRole}, ${isAccFlag}, ${sharePct}, ${salaryPi}, ${verifiedUser}) ON CONFLICT (pi_username) DO UPDATE SET role = ${requestedRole}, is_accountant = ${isAccFlag}, profit_share_pct = ${sharePct}, salary_pi = ${salaryPi}, added_by = ${verifiedUser}`;
      return res.status(200).json({ status: "saved", role: requestedRole, isAccountant: isAccFlag });
    }

    if (req.method === "DELETE") {
      const id = Number(req.body?.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid ID" });
      if (callerRole === "MANAGER") {
        const targetRow = await sql`SELECT role FROM shop_staff WHERE id = ${id}`;
        if (!targetRow.length || targetRow[0].role !== "STAFF") return res.status(403).json({ error: "Managers can only remove Staff accounts" });
      }
      await sql`DELETE FROM shop_staff WHERE id = ${id}`;
      return res.status(200).json({ status: "removed" });
    }
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
