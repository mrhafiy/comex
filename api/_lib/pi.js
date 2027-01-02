// The only place that talks to Pi's payment API. Pi's record of a payment is the truth;
// nothing the browser says about an amount or a payer is trusted.
const BASE = "https://api." + "minepi" + ".com/v2/payments";

const validId = (id) => typeof id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(id);

async function request(id, suffix = "", init = {}) {
  if (!validId(id)) return { ok: false, status: 400, data: null };
  const r = await fetch(`${BASE}/${id}${suffix}`, {
    ...init,
    headers: { Authorization: `Key ${process.env.PI_API_KEY}`, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(8000)
  });
  return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) };
}

const getPayment = (id) => request(id);
const approvePayment = (id) => request(id, "/approve", { method: "POST" });
const completePayment = (id, txid) => request(id, "/complete", { method: "POST", body: JSON.stringify({ txid }) });

// True only for a finished customer-to-COMEX payment made by this signed-in user.
function isSettled(payment, uid) {
  const s = payment?.status;
  return Boolean(
    uid && payment.user_uid === uid && payment.direction !== "app_to_user" &&
    s?.developer_completed && s.transaction_verified && !s.cancelled && !s.user_cancelled
  );
}

const covers = (paidPi, expectedPi, tolerance) => Number(paidPi) >= expectedPi * (1 - tolerance);

module.exports = { validId, getPayment, approvePayment, completePayment, isSettled, covers };
