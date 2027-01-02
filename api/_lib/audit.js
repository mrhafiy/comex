// Who did what: team actions that change money, stock, orders or staff.
// Uses the log table from migration 008, where vendor 0 means COMEX itself.
// A log that cannot be written must never block a customer or the shop.
async function recordAction(sql, { actor, role, action, target = "", detail = {} }) {
  try {
    await sql`
      INSERT INTO staff_audit_logs (vendor_id, actor_pi_username, actor_role, action, target_ref, meta_json)
      VALUES (${0}, ${actor}, ${role}, ${action}, ${String(target).slice(0, 120)}, ${JSON.stringify(detail).slice(0, 1000)})
    `;
  } catch (err) {
    console.error("audit", action, actor, target, err.message);
  }
}

module.exports = { recordAction };
