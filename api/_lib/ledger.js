// Each Pi payment can be used once per purpose. The database primary key enforces it,
// so two requests arriving together cannot both win.
async function claimPayment(sql, paymentId, purpose, username, verified = true) {
  const rows = await sql`
    INSERT INTO used_payments (payment_id, purpose, pi_username, verified)
    VALUES (${paymentId}, ${purpose}, ${username}, ${verified})
    ON CONFLICT (payment_id, purpose) DO NOTHING
    RETURNING payment_id
  `;
  return rows.length === 1;
}

async function releasePayment(sql, paymentId, purpose) {
  await sql`DELETE FROM used_payments WHERE payment_id = ${paymentId} AND purpose = ${purpose}`;
}

module.exports = { claimPayment, releasePayment };
