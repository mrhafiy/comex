// Gold that customers send into the COMEX vault. A deposit counts only once it has been checked
// here and recorded in used_payments, so old or made-up transfer references never move gold.
const { verifyHorizonDeposit } = require("./_auth");
const { claimPayment, releasePayment } = require("./_ledger");

const PURPOSE = "DEPOSIT";

// Is this a genuine, unused transfer into the vault? Looks only; records nothing.
async function checkDeposit(sql, { txHash, amount, wallet, username }) {
  const check = await verifyHorizonDeposit(txHash, amount, wallet, username);
  if (!check.valid) return { ok: false, error: check.error };
  const used = await sql`
    SELECT 1 AS ok FROM p2p_listings WHERE LOWER(deposit_tx_hash) = ${check.hash}
    UNION ALL SELECT 1 AS ok FROM orders WHERE LOWER(tx_hash) = ${check.hash}
    UNION ALL SELECT 1 AS ok FROM used_payments WHERE payment_id = ${check.hash} AND purpose = ${PURPOSE}
  `;
  if (used.length) return { ok: false, error: "That transfer has already been used." };
  return { ok: true, hash: check.hash };
}

async function claimDeposit(sql, opts) {
  const check = await checkDeposit(sql, opts);
  if (check.ok && !(await claimPayment(sql, check.hash, PURPOSE, opts.username))) {
    return { ok: false, error: "That transfer has already been used." };
  }
  return check;
}

const releaseDeposit = (sql, hash) => releasePayment(sql, hash, PURPOSE);

async function holdsGold(sql, listing) {
  const hash = String(listing.deposit_tx_hash || "").toLowerCase();
  if (!hash) return false;
  const rows = await sql`SELECT 1 AS ok FROM used_payments WHERE payment_id = ${hash} AND purpose = ${PURPOSE}`;
  return rows.length === 1;
}

// Looks for the buyer's Pi payment to the seller, marked with its one-off note. Returns its
// reference, or null if it isn't there. Throws if the blockchain can't be read.
async function findPiPayment({ to, amount, note }) {
  const base = `https://api.testnet.${"minepi"}.com`;
  const read = async (path) => {
    const r = await fetch(base + path, { signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error("blockchain unavailable");
    return (await r.json())?._embedded?.records || [];
  };
  for (const tx of await read(`/accounts/${to}/transactions?order=desc&limit=200`)) {
    if (tx.successful === false || String(tx.memo || "").trim() !== note) continue;
    const paid = (await read(`/transactions/${tx.hash}/operations`))
      .filter((op) => op.type === "payment" && op.to === to && op.asset_type === "native")
      .reduce((sum, op) => sum + Number(op.amount), 0);
    if (paid >= amount - 0.0000001) return String(tx.hash).toLowerCase();
  }
  return null;
}

module.exports = { checkDeposit, claimDeposit, releaseDeposit, holdsGold, findPiPayment };
