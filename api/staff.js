const { neon } = require("@neondatabase/serverless");
const { verifyPiSession, cleanText } = require("./_lib/auth");
const { recordAction } = require("./_lib/audit");

module.exports = async (req, res) => {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!dbUrl) return res.status(200).json({ role: "USER", isAccountant: false, staff: [], payouts: [] });
  const sql = neon(dbUrl);
  const OWNER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();

  try {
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

    // The activity log: who changed money, gold, stock or staff. Owner only, because
    // it holds pay amounts, and so nobody can watch whether their own actions were seen.
    if (req.method === "GET" && req.query?.view === "log") {
      if (callerRole !== "OWNER") return res.status(403).json({ error: "Only the owner can see the activity log." });
      const log = await sql`
        SELECT l.id, l.created_at, l.actor_pi_username, l.actor_role, l.action, l.target_ref, l.meta_json, v.shop_name
        FROM staff_audit_logs l LEFT JOIN vendors v ON v.id = l.vendor_id
        ORDER BY l.id DESC LIMIT 100
      `;
      return res.status(200).json({ log });
    }

    if (req.method === "GET") {
      if (callerRole === "OWNER" || callerRole === "MANAGER" || isAccountant) {
        let staff = await sql`SELECT * FROM shop_staff ORDER BY CASE WHEN role = 'MANAGER' THEN 1 WHEN role = 'ACCOUNTANT' THEN 2 ELSE 3 END, created_at DESC`;
        // Managers run the team, but only the owner and accountant see what people are paid.
        if (callerRole !== "OWNER" && !isAccountant) staff = staff.map(({ id, pi_username, role, created_at }) => ({ id, pi_username, role, created_at }));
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
        // Nothing here can send Pi (that needs a transfer signed by the app wallet), so this
        // only records a payment the Owner or Accountant makes from their own wallet.
        const txHash = "SENT_BY_HAND";
        await sql`UPDATE shop_staff SET total_paid_pi = COALESCE(total_paid_pi, 0) + ${amountPi}, last_paid_at = NOW() WHERE id = ${staffId}`;
        await sql`INSERT INTO staff_payouts (staff_id, pi_username, payout_type, amount_pi, tx_hash, paid_by, note) VALUES (${staffId}, ${member.pi_username}, ${payoutType}, ${amountPi}, ${txHash}, ${verifiedUser}, ${note})`;
        await recordAction(sql, { actor: verifiedUser, role: callerRole, action: "TEAM_PAYMENT_RECORDED", target: member.pi_username, detail: { amountPi, payoutType, note } });
        return res.status(200).json({ status: "recorded", amountPi, username: member.pi_username });
      }

      if (callerRole !== "OWNER" && callerRole !== "MANAGER") return res.status(403).json({ error: "Owner or Manager access required" });
      const target = cleanText(req.body?.pi_username, 40).replace(/^@/, "");
      if (!target || target.toLowerCase() === OWNER) return res.status(400).json({ error: "Enter a valid Pi username" });
      const requestedRole = ["STAFF", "MANAGER", "ACCOUNTANT"].includes(req.body?.role) ? req.body.role : "STAFF";
      if (callerRole === "MANAGER" && requestedRole !== "STAFF") return res.status(403).json({ error: "Only Owner can appoint Managers or Accountants" });

      // One person, however their name is capitalised.
      const [current] = await sql`SELECT role, is_accountant, profit_share_pct, salary_pi FROM shop_staff WHERE LOWER(pi_username) = ${target.toLowerCase()} ORDER BY id LIMIT 1`;
      if (callerRole === "MANAGER" && current && current.role !== "STAFF") return res.status(403).json({ error: "Only the Owner can change this person's role." });

      // Pay details only change when someone allowed to set them sends them; otherwise they stay.
      const sent = (name) => Number.isFinite(Number(req.body?.[name])) && req.body?.[name] !== null && req.body?.[name] !== "";
      const isAccFlag = requestedRole === "ACCOUNTANT" || (callerRole === "OWNER" ? Boolean(req.body?.is_accountant) : Boolean(current?.is_accountant));
      const sharePct = callerRole === "OWNER" && sent("profit_share_pct")
        ? Math.min(50, Math.max(0, Number(req.body.profit_share_pct)))
        : Number(current?.profit_share_pct || 0);
      const salaryPi = (callerRole === "OWNER" || isAccountant) && sent("salary_pi")
        ? Math.max(0, Number(req.body.salary_pi))
        : Number(current?.salary_pi || 0);

      if (current) {
        await sql`UPDATE shop_staff SET role = ${requestedRole}, is_accountant = ${isAccFlag}, profit_share_pct = ${sharePct}, salary_pi = ${salaryPi}, added_by = ${verifiedUser} WHERE LOWER(pi_username) = ${target.toLowerCase()}`;
      } else {
        await sql`INSERT INTO shop_staff (pi_username, role, is_accountant, profit_share_pct, salary_pi, added_by) VALUES (${target}, ${requestedRole}, ${isAccFlag}, ${sharePct}, ${salaryPi}, ${verifiedUser}) ON CONFLICT (pi_username) DO NOTHING`;
      }
      await recordAction(sql, { actor: verifiedUser, role: callerRole, action: "TEAM_SAVED", target, detail: { role: requestedRole, isAccountant: isAccFlag, salaryPi, sharePct } });
      return res.status(200).json({ status: "saved", role: requestedRole, isAccountant: isAccFlag });
    }

    if (req.method === "DELETE") {
      const id = Number(req.body?.id);
      if (!Number.isInteger(id)) return res.status(400).json({ error: "Invalid ID" });
      if (callerRole === "MANAGER") {
        const targetRow = await sql`SELECT role FROM shop_staff WHERE id = ${id}`;
        if (!targetRow.length || targetRow[0].role !== "STAFF") return res.status(403).json({ error: "Managers can only remove Staff accounts" });
      }
      // Every spelling of the name goes, so no access is left behind.
      const gone = await sql`DELETE FROM shop_staff WHERE LOWER(pi_username) = (SELECT LOWER(pi_username) FROM shop_staff WHERE id = ${id}) RETURNING pi_username, role`;
      if (gone.length) await recordAction(sql, { actor: verifiedUser, role: callerRole, action: "TEAM_REMOVED", target: gone[0].pi_username, detail: { role: gone[0].role } });
      return res.status(200).json({ status: "removed" });
    }
  } catch (err) {
    console.error("staff", err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
