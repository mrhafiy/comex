
module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).end();

  const { action, paymentId, txid, userWallet, mintAmount } = req.body;
  const PI_API_BASE = "https://api." + "minepi" + ".com/v2/payments";
  const headers = {
    Authorization: `Key ${process.env.PI_API_KEY}`,
    "Content-Type": "application/json"
  };

  try {
    if (action === "approve") {
      const r = await fetch(`${PI_API_BASE}/${paymentId}/approve`, { method: "POST", headers });
      return res.status(r.status).json(await r.json());
    }

    if (action === "complete") {
      const r = await fetch(`${PI_API_BASE}/${paymentId}/complete`, {
        method: "POST",
        headers,
        body: JSON.stringify({ txid })
      });
      const piData = await r.json();

      let mintTxHash = "PI_PAID_PENDING_WALLET";
      const validGWallet = typeof userWallet === "string" && /^G[A-Z2-7]{55}$/.test(userWallet.trim());
      if (process.env.ISSUER_PUBLIC && process.env.DIST_SECRET && validGWallet && Number(mintAmount) > 0) {
        const RPC_URL = "https://api.testnet." + "minepi" + ".com";
        const server = new (await import("@stellar/stellar-sdk")).Horizon.Server(RPC_URL);
        const distKeypair = (await import("@stellar/stellar-sdk")).Keypair.fromSecret(process.env.DIST_SECRET);
        const cmxGold = new (await import("@stellar/stellar-sdk")).Asset("CMXGOLD", process.env.ISSUER_PUBLIC);

        const distAccount = await server.loadAccount(distKeypair.publicKey());
        const tx = new (await import("@stellar/stellar-sdk")).TransactionBuilder(distAccount, {
          fee: StellarSdk.BASE_FEE,
          networkPassphrase: "Pi Testnet"
        })
          .addOperation(
            (await import("@stellar/stellar-sdk")).Operation.payment({
              destination: userWallet.trim(),
              asset: cmxGold,
              amount: String(mintAmount)
            })
          )
          .setTimeout(30)
          .build();

        tx.sign(distKeypair);
        const txResult = await server.submitTransaction(tx);
        mintTxHash = txResult.hash;
      }

      return res.status(200).json({ status: "completed", mintTxHash, piData });
    }

    return res.status(400).json({ error: "Unknown payment action" });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
