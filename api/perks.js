const { neon } = require("@neondatabase/serverless");
const {
  Contract, Keypair, TransactionBuilder, Address,
  nativeToScVal, scValToNative, rpc
} = require("@stellar/stellar-sdk");
const { verifyPiSession, cleanText } = require("./_auth");
const pi = require("./_pi");
const { claimPayment } = require("./_ledger");

const MAX_SUPPLY_314K = 3140;
const NET_PASS = process.env.PI_NETWORK_PASSPHRASE || "Pi Testnet";
const IS_TESTNET = NET_PASS !== "Pi Network";
const MINT_PRICE_PI = IS_TESTNET ? 3.14 : 3140;
const RPC_URL = IS_TESTNET
  ? "https://" + ["rpc", "testnet", "minepi", "com"].join(".")
  : "https://" + ["rpc", "mainnet", "minepi", "com"].join(".");
const PI_API_BASE = "https://api." + "minepi" + ".com/v2/payments";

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

async function mintWaferOnChain(contractId, recipientWallet) {
  const secret = process.env.DIST_SECRET;
  if (!secret) throw new Error("MISSING_DIST_SECRET");
  const kp = Keypair.fromSecret(secret);
  const { server, contract } = getContractClient(contractId);
  const acct = await server.getAccount(kp.publicKey());
  const built = new TransactionBuilder(acct, { fee: "100000", networkPassphrase: NET_PASS })
    .addOperation(contract.call("mint_wafer", new Address(recipientWallet).toScVal()))
    .setTimeout(60).build();
  const prep = await server.prepareTransaction(built);
  prep.sign(kp);
  const sent = await server.sendTransaction(prep);
  if (sent.status === "ERROR") throw new Error("SOROBAN_SEND_ERROR");
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 1500));
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") return { tokenId: Number(scValToNative(res.returnValue)), txHash: sent.hash };
    if (res.status === "FAILED") throw new Error("SOROBAN_TX_FAILED");
  }
  throw new Error("SOROBAN_TX_TIMEOUT");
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
      ownedTokenIds
    });
  }

  if (req.method !== "POST") return res.status(405).json({ error: "METHOD_NOT_ALLOWED" });
  try {
  const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  const contractId = process.env.GENESIS_314K_CONTRACT_ID;
  if (!dbUrl || !contractId) return res.status(503).json({ error: "PERKS_BACKEND_NOT_CONFIGURED" });

  const auth = await verifyPiSession(req);
  if (!auth?.uid) return res.status(401).json({ error: "Please sign in again." });

  const action = cleanText(req.body?.action || "claim", 24);
  const piHeaders = { Authorization: `Key ${process.env.PI_API_KEY}`, "Content-Type": "application/json" };

  if (action === "approve") {
    const paymentId = cleanText(req.body?.paymentId, 128);
    const found = await pi.getPayment(paymentId);
    if (!found.ok || found.data.metadata?.type !== "GENESIS_314K_MINT" || Number(found.data.amount) < MINT_PRICE_PI - 0.001) {
      return res.status(400).json({ error: "We couldn't confirm your payment. Please contact us." });
    }
    const r = await fetch(`${PI_API_BASE}/${paymentId}/approve`, { method: "POST", headers: piHeaders });
    return res.status(r.status).json(await r.json());
  }

  if (action === "complete") {
    const paymentId = cleanText(req.body?.paymentId, 128);
    const txid = cleanText(req.body?.txid, 128);
    const userWallet = cleanText(req.body?.userWallet, 64);
    if (!paymentId || !txid || !/^G[A-Z2-7]{55}$/.test(userWallet)) {
      return res.status(400).json({ error: "INVALID_MINT_COMPLETE_PAYLOAD" });
    }
    const r = await fetch(`${PI_API_BASE}/${paymentId}/complete`, {
      method: "POST", headers: piHeaders, body: JSON.stringify({ txid })
    });
    const piData = await r.json();
    if (!r.ok || piData.user_uid !== auth.uid || Math.abs(Number(piData.amount) - MINT_PRICE_PI) > 0.001) {
      return res.status(400).json({ error: "INVALID_PAYMENT_AMOUNT", expected: MINT_PRICE_PI, got: piData.amount });
    }
    const sql = neon(dbUrl);
    const existing = await sql`SELECT token_id, tx_hash FROM genesis_mints WHERE payment_id = ${paymentId}`;
    if (existing.length) return res.status(200).json({ ok: true, tokenId: existing[0].token_id, txHash: existing[0].tx_hash });

    // Claimed before minting, so two requests for one payment cannot both mint.
    if (!(await claimPayment(sql, paymentId, "PASS", auth.username))) {
      return res.status(409).json({ error: "This pass is already being issued." });
    }
    const minted = await mintWaferOnChain(contractId, userWallet);
    await sql`
      INSERT INTO genesis_mints (payment_id, token_id, pi_uid, wallet_pubkey, tx_hash)
      VALUES (${paymentId}, ${minted.tokenId}, ${auth.uid}, ${userWallet}, ${minted.txHash})
      ON CONFLICT (payment_id) DO NOTHING
    `;
    return res.status(200).json({ ok: true, tokenId: minted.tokenId, txHash: minted.txHash, mintPricePi: MINT_PRICE_PI });
  }

  const eventId = cleanText(req.body?.eventId, 64);
  const walletPublicKey = cleanText(req.body?.walletPublicKey, 64);
  const tokenId = Number(req.body?.tokenId);
  if (!eventId || !walletPublicKey || !Number.isInteger(tokenId) || tokenId < 1 || tokenId > MAX_SUPPLY_314K) {
    return res.status(400).json({ error: "INVALID_CLAIM_PAYLOAD" });
  }
  const sql = neon(dbUrl);
  let isOwner = false;
  try {
    const onChainOwner = await fetchOnChainOwner(contractId, tokenId);
    if (onChainOwner && onChainOwner === walletPublicKey) isOwner = true;
  } catch {}
  if (!isOwner) {
    const dbMint = await sql`SELECT 1 FROM genesis_mints WHERE token_id = ${tokenId} AND wallet_pubkey = ${walletPublicKey} LIMIT 1`;
    if (dbMint.length) isOwner = true;
  }
  if (!isOwner) {
    return res.status(403).json({ error: "NOT_WAFER_OWNER (Mint Wafer #" + tokenId + " first)" });
  }
  const perks = await sql`SELECT event_id, title, perk_type, discount_bps FROM event_perks WHERE event_id = ${eventId} AND active = TRUE`;
  if (!perks.length) return res.status(404).json({ error: "EVENT_PERK_NOT_ACTIVE" });

  const inserted = await sql`
    INSERT INTO perk_claims (event_id, token_id, pi_uid, wallet_pubkey)
    VALUES (${eventId}, ${tokenId}, ${auth.uid}, ${walletPublicKey})
    ON CONFLICT (event_id, token_id) DO NOTHING
    RETURNING id, claimed_at
  `;
  if (!inserted.length) return res.status(409).json({ error: "TOKEN_ALREADY_CLAIMED_FOR_EVENT", eventId, tokenId });
  return res.status(200).json({ ok: true, claimId: inserted[0].id, claimedAt: inserted[0].claimed_at, perk: perks[0] });
  } catch (err) {
    console.error("perks", err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
