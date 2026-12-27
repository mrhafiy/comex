const oracleHandler = require("./oracle.js");
const { rateLimit, posNum, safeId } = require("./_guard");

const MAX_1H_DROP_BPS = 1000;   // 10.00% 1h crash circuit breaker
const MAX_TWAP_DEV_BPS = 300;   // 3.00% Spot vs 15m-TWAP divergence cap
const SINGLE_TX_CMX_CAP = 100;  // 1.00g (100 CMXGOLD) max per tx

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

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();
  if (!rateLimit(req, res, { key: "payment", max: 20, windowMs: 60000 })) return;
  const cleanAction = safeId(req.body?.action, 24);
  const cleanPayId = safeId(req.body?.paymentId, 80);
  if (!["approve", "complete"].includes(cleanAction) || !cleanPayId) {
    return res.status(400).json({ error: "Invalid payment action or paymentId" });
  }
  if (req.body?.mintAmount !== undefined && posNum(req.body.mintAmount, { min: 0.01, max: SINGLE_TX_CMX_CAP }) === null) {
    return res.status(400).json({ error: "Invalid mintAmount" });
  }

  const { action, paymentId, txid, userWallet, mintAmount } = req.body;
  const PI_API_BASE = "https://api." + "minepi" + ".com/v2/payments";
  const headers = {
    Authorization: `Key ${process.env.PI_API_KEY}`,
    "Content-Type": "application/json",
  };

  try {
    if (action === "approve") {
      if (Number(mintAmount) > SINGLE_TX_CMX_CAP) {
        return res.status(400).json({ error: `Exceeds single-tx cap (${SINGLE_TX_CMX_CAP} CMXGOLD)` });
      }
      const guard = await checkOracleCircuitBreaker();
      if (!guard.safe) {
        return res.status(503).json({
          error: "Minting paused by COMEX Volatility Circuit Breaker",
          reason: guard.reason,
        });
      }

      const r = await fetch(`${PI_API_BASE}/${paymentId}/approve`, { method: "POST", headers });
      return res.status(r.status).json(await r.json());
    }

    if (action === "complete") {
      const r = await fetch(`${PI_API_BASE}/${paymentId}/complete`, {
        method: "POST",
        headers,
        body: JSON.stringify({ txid }),
      });
      const piData = await r.json();

      let mintTxHash = "PI_PAID_PENDING_WALLET";
      let oracleAudit = null;
      const validGWallet =
        typeof userWallet === "string" && /^G[A-Z2-7]{55}$/.test(userWallet.trim());

      if (
        process.env.ISSUER_PUBLIC &&
        process.env.DIST_SECRET &&
        validGWallet &&
        Number(mintAmount) > 0
      ) {
        const guard = await checkOracleCircuitBreaker();
        oracleAudit = guard.oracleData
          ? {
              timestamp: guard.oracleData.payload.timestamp,
              sig: guard.oracleData.oracle_sig_hex,
            }
          : null;

        if (!guard.safe || Number(mintAmount) > SINGLE_TX_CMX_CAP) {
          mintTxHash = `HELD_BY_CIRCUIT_BREAKER:${guard.reason || "SINGLE_TX_CAP"}`;
        } else {
          const StellarSdk = await import("@stellar/stellar-sdk");
          const RPC_URL = "https://api.testnet." + "minepi" + ".com";
          const server = new StellarSdk.Horizon.Server(RPC_URL);
          const distKeypair = StellarSdk.Keypair.fromSecret(process.env.DIST_SECRET);
          const cmxGold = new StellarSdk.Asset("CMXGOLD", process.env.ISSUER_PUBLIC);

          let hasTrust = false;
          try {
            const destAccount = await server.loadAccount(userWallet.trim());
            hasTrust = (destAccount.balances || []).some(
              (b) => b.asset_code === "CMXGOLD" && b.asset_issuer === process.env.ISSUER_PUBLIC
            );
          } catch {}

          if (!hasTrust) {
            mintTxHash = "VAULT_LEDGER_CREDITED";
          } else {
            const distAccount = await server.loadAccount(distKeypair.publicKey());
            const tx = new StellarSdk.TransactionBuilder(distAccount, {
              fee: "100000",
              networkPassphrase: "Pi Testnet",
            })
              .addOperation(
                StellarSdk.Operation.payment({
                  destination: userWallet.trim(),
                  asset: cmxGold,
                  amount: String(mintAmount),
                })
              )
              .setTimeout(30)
              .build();

            tx.sign(distKeypair);
            const txResult = await server.submitTransaction(tx);
            mintTxHash = txResult.hash;
          }
        }
      }

      return res.status(200).json({ status: "completed", mintTxHash, oracleAudit, piData });
    }

    return res.status(400).json({ error: "Unknown payment action" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
