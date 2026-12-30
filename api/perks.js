const { neon } = require("@neondatabase/serverless");
const {
  Contract, Keypair, TransactionBuilder, Address,
  nativeToScVal, scValToNative, rpc
} = require("@stellar/stellar-sdk");
const { verifyPiSession, cleanText } = require("./_auth");
const pi = require("./_pi");
const { claimPayment, releasePayment } = require("./_ledger");
const { rateLimit } = require("./_guard");

const MAX_SUPPLY_314K = 3140;
const NET_PASS = process.env.PI_NETWORK_PASSPHRASE || "Pi Testnet";
const IS_TESTNET = NET_PASS !== "Pi Network";
const MINT_PRICE_PI = IS_TESTNET ? 3.14 : 3140;
const RPC_URL = IS_TESTNET
  ? "https://" + ["rpc", "testnet", "minepi", "com"].join(".")
  : "https://" + ["rpc", "mainnet", "minepi", "com"].join(".");
const PASS_TYPE = "GENESIS_314K_MINT";
const LOCK = "PASS_ISSUING";
const SENT = "PASS_TX:";
const POLL_MS = Number(process.env.SOROBAN_POLL_MS) || 1500;

const UNCONFIRMED = "We couldn't confirm your payment. Please contact us.";
const NOT_READY = "Your payment is safe, but your pass isn't ready yet. Tap Finish My Pass to try again.";
const WAITING = { status: 409, body: { error: "Your pass is on its way. Please check again in a minute.", pending: true } };

const isWallet = (w) => /^G[A-Z2-7]{55}$/.test(w || "");
const isPassPayment = (p) =>
  p?.metadata?.type === PASS_TYPE && p.direction !== "app_to_user" && Number(p.amount) >= MINT_PRICE_PI - 0.001;
// An error after which nothing can have been issued, so trying again is safe.
const notIssued = (code) => Object.assign(new Error(code), { safeToRetry: true });

function getContractClient(contractId) {
  return { server: new rpc.Server(RPC_URL), contract: new Contract(contractId) };
}

async function fetchOnChainOwner(contractId, tokenId) {
  const { server, contract } = getContractClient(contractId);
  const dummy = Keypair.random().publicKey();
  const acct = { accountId: () => dummy, sequenceNumber: () => "0", incrementSequenceNumber: () => {} };
  const tx = new TransactionBuilder(acct, { fee: "100", networkPassphrase: NET_PASS })
    .addOperation(contract.call("owner_of", nativeToScVal(tokenId, { type: "u32" })))
    .setTimeout(30).build();
  const sim = await server.simulateTransaction(tx);
  if (!rpc.Api.isSimulationSuccess(sim) || !sim.result) return null;
  return String(scValToNative(sim.result.retval));
}

// onSigned records the transaction before it is sent, so an interrupted attempt can always be checked.
async function mintWaferOnChain(contractId, recipientWallet, onSigned) {
  const kp = Keypair.fromSecret(process.env.DIST_SECRET);
  const { server, contract } = getContractClient(contractId);
  const acct = await server.getAccount(kp.publicKey());
  const built = new TransactionBuilder(acct, { fee: "100000", networkPassphrase: NET_PASS })
    .addOperation(contract.call("mint_wafer", new Address(recipientWallet).toScVal()))
    .setTimeout(60).build();
  const prep = await server.prepareTransaction(built);
  prep.sign(kp);
  const hash = prep.hash().toString("hex");
  await onSigned(hash);
  const sent = await server.sendTransaction(prep);
  if (sent.status === "ERROR" || sent.status === "TRY_AGAIN_LATER") throw notIssued("SOROBAN_SEND_ERROR");
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, POLL_MS));
    const res = await server.getTransaction(hash);
    if (res.status === "SUCCESS") return { tokenId: Number(scValToNative(res.returnValue)), txHash: hash };
    if (res.status === "FAILED") throw notIssued("SOROBAN_TX_FAILED");
  }
  throw new Error("SOROBAN_TX_TIMEOUT");
}

// Issues the pass for one paid payment. Safe to call again: it never issues twice for a payment.
async function issuePass(sql, contractId, { paymentId, wallet, uid, username }) {
  const record = async (tokenId, txHash) => {
    await sql`
      INSERT INTO genesis_mints (payment_id, token_id, pi_uid, wallet_pubkey, tx_hash)
      VALUES (${paymentId}, ${tokenId}, ${uid}, ${wallet}, ${txHash})
      ON CONFLICT (payment_id) DO NOTHING
    `;
    return { status: 200, body: { ok: true, tokenId, txHash } };
  };
  const done = await sql`SELECT token_id, tx_hash FROM genesis_mints WHERE payment_id = ${paymentId}`;
  if (done.length) return { status: 200, body: { ok: true, tokenId: done[0].token_id, txHash: done[0].tx_hash } };

  // Transactions expire after a minute, so an attempt older than three can no longer go through.
  const rows = await sql`
    SELECT purpose, created_at < NOW() - INTERVAL '3 minutes' AS stale FROM used_payments
    WHERE payment_id = ${paymentId} AND (purpose = ${LOCK} OR purpose LIKE 'PASS_TX:%')
  `;
  const earlier = rows.find((r) => r.purpose !== LOCK);
  let held = false;
  if (earlier) {
    const hash = earlier.purpose.slice(SENT.length);
    const found = await getContractClient(contractId).server.getTransaction(hash);
    if (found.status === "SUCCESS") return record(Number(scValToNative(found.returnValue)), hash);
    if (found.status !== "FAILED" && !earlier.stale) return WAITING;
    const dropped = await sql`DELETE FROM used_payments WHERE payment_id = ${paymentId} AND purpose = ${earlier.purpose} RETURNING payment_id`;
    if (!dropped.length) return WAITING;
    await releasePayment(sql, paymentId, LOCK);
  } else if (rows.length) {
    const taken = await sql`
      UPDATE used_payments SET created_at = NOW()
      WHERE payment_id = ${paymentId} AND purpose = ${LOCK} AND created_at < NOW() - INTERVAL '3 minutes'
      RETURNING payment_id
    `;
    if (!taken.length) return WAITING;
    held = true;
  }
  if (!held && !(await claimPayment(sql, paymentId, LOCK, username))) return WAITING;

  let sentHash = "";
  try {
    const minted = await mintWaferOnChain(contractId, wallet, async (hash) => {
      await claimPayment(sql, paymentId, SENT + hash, username);
      sentHash = hash;
    });
    return await record(minted.tokenId, minted.txHash);
  } catch (err) {
    console.error("pass issue", paymentId, err);
    // Once sent and unanswered it may still go through, so it stays locked until checked.
    if (sentHash && !err.safeToRetry) return WAITING;
    if (sentHash) await releasePayment(sql, paymentId, SENT + sentHash);
    await releasePayment(sql, paymentId, LOCK);
    return { status: 502, body: { error: NOT_READY, pending: true } };
  }
}

// The newest pass this person paid for and has not received, if any.
async function duePayment(sql, uid, username) {
  const rows = await sql`
    SELECT u.payment_id FROM used_payments u LEFT JOIN genesis_mints g ON g.payment_id = u.payment_id
    WHERE u.pi_username = ${username} AND u.purpose IN ('PASS_DUE', 'PASS') AND g.payment_id IS NULL
    GROUP BY u.payment_id ORDER BY MIN(u.created_at) DESC LIMIT 5
  `;
  for (const { payment_id } of rows) {
    const found = await pi.getPayment(payment_id);
    let payment = found.ok ? found.data : null;
    if (!isPassPayment(payment) || payment.user_uid !== uid) continue;
    const s = payment.status || {};
    if (s.cancelled || s.user_cancelled) { await releasePayment(sql, payment_id, "PASS_DUE"); continue; }
    if (!s.developer_completed && s.transaction_verified && payment.transaction?.txid) {
      const finished = await pi.completePayment(payment_id, payment.transaction.txid);
      if (finished.ok) payment = finished.data;
    }
    if (pi.isSettled(payment, uid)) return payment;
  }
  return null;
}

module.exports = async function handler(req, res) {
  if (req.method === "GET") {
    const wallet = cleanText(req.query.wallet || "", 64);
    const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    const contractId = process.env.GENESIS_314K_CONTRACT_ID;
    let ownedTokenIds = [];
    if (/^G[A-Z2-7]{55}$/.test(wallet) && dbUrl && contractId) {
      try {
        const sql = neon(dbUrl);
        const rows = await sql`SELECT DISTINCT token_id FROM genesis_mints WHERE wallet_pubkey = ${wallet} ORDER BY token_id ASC LIMIT 20`;
        const ids = rows.map(r => Number(r.token_id));
        for (const id of ids) {
          const owner = await fetchOnChainOwner(contractId, id);
          if (owner === wallet) ownedTokenIds.push(id);
        }
      } catch {}
    }
    let pendingPass = false;
    if (req.query.due && dbUrl) {
      try {
        const auth = await verifyPiSession(req);
        if (auth?.uid) pendingPass = Boolean(await duePayment(neon(dbUrl), auth.uid, auth.username));
      } catch (err) {
        console.error("pass due", err);
      }
    }
    const tokenId = Math.min(MAX_SUPPLY_314K, Math.max(1, Number(req.query.tokenId || 1)));
    return res.status(200).json({
      collection: "COMEX Genesis 3.14K Edition",
      network: NET_PASS,
      isTestnet: IS_TESTNET,
      mintPricePi: MINT_PRICE_PI,
      mintPriceLabel: IS_TESTNET ? "3.14 π (Testnet)" : "3,140 π (3.14K)",
      maxSupply: MAX_SUPPLY_314K,
      backedByBullion: false,
      tokenId,
      serial: "NO. " + String(tokenId).padStart(4, "0"),
      ownedTokenIds,
      pendingPass
    });
  }

  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  if (!rateLimit(req, res, { key: "perks", max: 30, windowMs: 60000 })) return;
  const send = (out) => res.status(out.status).json(out.body);
  try {
    const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    const contractId = process.env.GENESIS_314K_CONTRACT_ID;
    if (!dbUrl || !contractId || !process.env.DIST_SECRET) {
      return res.status(503).json({ error: "Passes aren't available right now. Please try again later." });
    }

    const auth = await verifyPiSession(req);
    if (!auth?.uid) return res.status(401).json({ error: "Please sign in again." });

    const sql = neon(dbUrl);
    const action = cleanText(req.body?.action || "", 24);
    const paymentId = cleanText(req.body?.paymentId, 128);
    const userWallet = cleanText(req.body?.userWallet, 64);
    const buyer = { uid: auth.uid, username: auth.username };
    const walletFor = (payment) => (isWallet(payment.metadata?.userWallet) ? payment.metadata.userWallet : userWallet);

    if (action === "approve") {
      const found = await pi.getPayment(paymentId);
      if (!found.ok || !isPassPayment(found.data) || found.data.user_uid !== auth.uid || found.data.status?.cancelled) {
        return res.status(400).json({ error: UNCONFIRMED });
      }
      const [{ n }] = await sql`SELECT COUNT(*)::int AS n FROM genesis_mints`;
      if (n >= MAX_SUPPLY_314K) return res.status(409).json({ error: "All passes are taken." });
      // Remembered now, so a paid pass can still be issued if the app closes before we hear back.
      await claimPayment(sql, paymentId, "PASS_DUE", auth.username, false);
      const approved = await pi.approvePayment(paymentId);
      if (!approved.ok) return res.status(400).json({ error: UNCONFIRMED });
      return res.status(200).json(approved.data);
    }

    if (action === "complete") {
      const txid = cleanText(req.body?.txid, 128);
      if (!pi.validId(paymentId) || !txid || !isWallet(userWallet)) {
        return res.status(400).json({ error: "Something went wrong. Please try again." });
      }
      const found = await pi.getPayment(paymentId);
      if (!found.ok || !isPassPayment(found.data) || found.data.user_uid !== auth.uid) {
        return res.status(400).json({ error: UNCONFIRMED });
      }
      let payment = found.data;
      if (!payment.status?.developer_completed) {
        const finished = await pi.completePayment(paymentId, txid);
        payment = finished.ok ? finished.data : (await pi.getPayment(paymentId)).data;
      }
      if (!pi.isSettled(payment, auth.uid)) return res.status(400).json({ error: UNCONFIRMED });
      await claimPayment(sql, paymentId, "PASS_DUE", auth.username);
      return send(await issuePass(sql, contractId, { ...buyer, paymentId, wallet: walletFor(payment) }));
    }

    if (action === "finish") {
      const payment = await duePayment(sql, auth.uid, auth.username);
      if (!payment) return res.status(404).json({ error: "No pass is waiting for you." });
      const wallet = walletFor(payment);
      if (!isWallet(wallet)) return res.status(400).json({ error: "Add your wallet under My Details first." });
      return send(await issuePass(sql, contractId, { ...buyer, paymentId: payment.identifier, wallet }));
    }

    return res.status(400).json({ error: "Something went wrong. Please try again." });
  } catch (err) {
    console.error("perks", err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
