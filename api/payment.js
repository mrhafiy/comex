const oracleHandler = require("./oracle.js");
const { neon } = require("@neondatabase/serverless");
const { verifyPiSession } = require("./_auth");
const pi = require("./_pi");
const { quote } = require("./_checkout");
const { claimPayment } = require("./_ledger");
const { rules } = require("./_money");
const { checkDeposit } = require("./_deposit");
const { rateLimit } = require("./_guard");

const MAX_1H_DROP_BPS = 1000;   // 10.00% 1h crash circuit breaker
const MAX_TWAP_DEV_BPS = 300;   // 3.00% Spot vs 15m-TWAP divergence cap
const GOLD_TYPES = ["BUY_GOLD", "SUBSCRIPTION"];
const PENDING = "PI_PAID_PENDING_WALLET";

const UNCONFIRMED = "We couldn't confirm your payment. Please contact us.";

async function checkOracleCircuitBreaker() {
  let oracleData = null;
  await oracleHandler(
    {},
    {
      status: () => ({
        json: (d) => {
          oracleData = d;
        },
      }),
    }
  );

  if (!oracleData || !oracleData.payload || !oracleData.oracle_sig_hex) {
    return { safe: false, reason: "ORACLE_UNAVAILABLE" };
  }

  const { spot_pi_per_cmx, twap_15m_pi_per_cmx, drop_1h_bps } = oracleData.payload;

  if (drop_1h_bps > MAX_1H_DROP_BPS) {
    return { safe: false, reason: `CIRCUIT_BREAKER_1H_DROP_${drop_1h_bps}_BPS`, oracleData };
  }

  const devBps = Math.round(
    (Math.abs(spot_pi_per_cmx - twap_15m_pi_per_cmx) / twap_15m_pi_per_cmx) * 10000
  );
  if (devBps > MAX_TWAP_DEV_BPS) {
    return { safe: false, reason: `TWAP_DEVIATION_${devBps}_BPS`, oracleData };
  }

  return { safe: true, oracleData };
}

// Refuses a payment before the customer is charged if it cannot be honoured.
async function approve(req, res, sql) {
  const session = await verifyPiSession(req);
  if (!session) return res.status(401).json({ error: "Please sign in again." });

  const found = await pi.getPayment(req.body.paymentId);
  if (!found.ok || found.data.user_uid !== session.uid) return res.status(400).json({ error: UNCONFIRMED });

  const meta = found.data.metadata;
  if (meta?.type === "BUY_GOLD" && Number(meta.cmx) > rules.singleTxCmxCap) {
    return res.status(400).json({ error: "You can buy up to 1g at a time." });
  }
  const price = await quote(sql, meta, session.username);
  if (price?.paused) return res.status(503).json({ error: "Pi price isn't available right now. Please try again shortly." });
  if (!price) return res.status(400).json({ error: "This item isn't available right now." });
  if (!pi.covers(found.data.amount, price.pi, rules.approveTolerance)) {
    return res.status(409).json({ error: "The price has changed. Please try again." });
  }

  // Redeeming hands over metal for gold the customer has sent in, so check it arrived before taking the fee.
  if (meta.type === "REDEEM_CMX") {
    const sentIn = sql && (await checkDeposit(sql, { txHash: meta.deposit, amount: price.cmx, wallet: String(meta.wallet || ""), username: session.username }));
    if (!sentIn?.ok) return res.status(400).json({ error: "We couldn't find your gold in the vault. Please check the transfer reference." });
  }

  const guard = await checkOracleCircuitBreaker();
  if (!guard.safe) {
    console.warn("approve paused:", guard.reason);
    return res.status(503).json({ error: "Buying is paused while prices settle. Please try again shortly." });
  }

  const r = await pi.approvePayment(req.body.paymentId);
  if (!r.ok) return res.status(400).json({ error: UNCONFIRMED });
  return res.status(200).json(r.data);
}

// Sends gold only to the signed-in payer, only for what was paid, and only once.
async function deliverGold(req, sql, payment) {
  const meta = payment?.metadata;
  const wallet = typeof req.body.userWallet === "string" ? req.body.userWallet.trim() : "";
  if (
    !GOLD_TYPES.includes(meta?.type) ||
    !/^G[A-Z2-7]{55}$/.test(wallet) ||
    !process.env.ISSUER_PUBLIC ||
    !process.env.DIST_SECRET
  ) return { ref: PENDING };

  const session = await verifyPiSession(req);
  if (!session || !pi.isSettled(payment, session.uid)) return { ref: PENDING };

  // Without a database we cannot prove a payment is unused, so nothing is sent.
  if (!sql) return { ref: "HELD_FOR_REVIEW" };

  const price = await quote(sql, meta, session.username);
  if (!price || !pi.covers(payment.amount, price.pi, rules.settleTolerance)) return { ref: "HELD_FOR_REVIEW" };

  const guard = await checkOracleCircuitBreaker();
  const audit = guard.oracleData
    ? { timestamp: guard.oracleData.payload.timestamp, sig: guard.oracleData.oracle_sig_hex }
    : null;
  if (!guard.safe) return { ref: `HELD_BY_CIRCUIT_BREAKER:${guard.reason}`, audit };

  if (!(await claimPayment(sql, payment.identifier, "GOLD", session.username))) {
    return { ref: "ALREADY_DELIVERED", audit };
  }

  // From here the claim is never released: if sending fails part-way, a person must check it.
  try {
    const StellarSdk = require("@stellar/stellar-sdk");
    const server = new StellarSdk.Horizon.Server("https://api.testnet." + "minepi" + ".com");
    const distKeypair = StellarSdk.Keypair.fromSecret(process.env.DIST_SECRET);
    const cmxGold = new StellarSdk.Asset("CMXGOLD", process.env.ISSUER_PUBLIC);

    let hasTrust = false;
    try {
      const destAccount = await server.loadAccount(wallet);
      hasTrust = (destAccount.balances || []).some(
        (b) => b.asset_code === "CMXGOLD" && b.asset_issuer === process.env.ISSUER_PUBLIC
      );
    } catch {}
    if (!hasTrust) return { ref: "VAULT_LEDGER_CREDITED", audit };

    const distAccount = await server.loadAccount(distKeypair.publicKey());
    const tx = new StellarSdk.TransactionBuilder(distAccount, { fee: "100000", networkPassphrase: "Pi Testnet" })
      .addOperation(StellarSdk.Operation.payment({ destination: wallet, asset: cmxGold, amount: String(price.cmx) }))
      .setTimeout(30)
      .build();
    tx.sign(distKeypair);
    const hash = (await server.submitTransaction(tx)).hash;
    await claimPayment(sql, payment.identifier, "SENT", session.username).catch(() => {});
    return { ref: hash, audit };
  } catch (err) {
    console.error("gold delivery failed", payment.identifier, err);
    return { ref: "HELD_FOR_REVIEW", audit };
  }
}

async function complete(req, res, sql) {
  const { paymentId, txid } = req.body;
  const r = await pi.completePayment(paymentId, txid);
  let payment = r.data;
  if (!r.ok) {
    // A retry of an already-finished payment is fine; anything else is not.
    const found = await pi.getPayment(paymentId);
    if (!found.ok || !found.data.status?.developer_completed) return res.status(400).json({ error: UNCONFIRMED });
    payment = found.data;
  }
  const delivery = await deliverGold(req, sql, payment);
  return res.status(200).json({ status: "completed", mintTxHash: delivery.ref, oracleAudit: delivery.audit || null });
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  try {
    const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    const sql = dbUrl ? neon(dbUrl) : null;
    const action = req.body?.action;
    // "complete" gets more room: the customer has already paid by then.
    const limit = action === "complete" ? 60 : 20;
    if (!rateLimit(req, res, { key: "payment_" + (action === "complete" ? "done" : "start"), max: limit, windowMs: 60000 })) return;

    if (action === "approve") return await approve(req, res, sql);
    if (action === "complete") return await complete(req, res, sql);
    return res.status(400).json({ error: "Something went wrong. Please try again." });
  } catch (err) {
    console.error("payment", err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
