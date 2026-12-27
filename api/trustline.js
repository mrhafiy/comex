

module.exports = async (req, res) => {
  const StellarSdk = await import("@stellar/stellar-sdk");
  const RPC_URL = "https://api.testnet." + "minepi" + ".com";
  const server = new StellarSdk.Horizon.Server(RPC_URL);
  const issuerPublic = process.env.ISSUER_PUBLIC;
  const escrowPublic = process.env.DIST_PUBLIC;

  if (!issuerPublic) {
    return res.status(200).json({
      configured: false,
      escrowPublic: escrowPublic || "PENDING_ENV_SETUP",
      message: "Set ISSUER_PUBLIC and DIST_PUBLIC in Vercel Production env vars to activate live Horizon checks."
    });
  }

  const wallet = ((req.query.wallet || req.body?.wallet) || "").trim();
  if (!wallet.startsWith("G") || wallet.length !== 56) {
    return res.status(400).json({ error: "Enter a valid 56-character G... address" });
  }

  try {
    const account = await server.loadAccount(wallet);
    const existing = account.balances.find(
      (b) => b.asset_code === "CMXGOLD" && b.asset_issuer === issuerPublic
    );

    if (existing) {
      return res.status(200).json({
        hasTrustline: true,
        balance: existing.balance,
        escrowPublic
      });
    }

    // Build an unsigned changeTrust XDR transaction ready for the user's wallet to sign
    const cmxGold = new StellarSdk.Asset("CMXGOLD", issuerPublic);
    const tx = new StellarSdk.TransactionBuilder(account, {
      fee: StellarSdk.BASE_FEE,
      networkPassphrase: "Pi Testnet"
    })
      .addOperation(StellarSdk.Operation.changeTrust({ asset: cmxGold, limit: "1000000" }))
      .setTimeout(300)
      .build();

    return res.status(200).json({
      hasTrustline: false,
      unsignedXdr: tx.toXDR(),
      issuerPublic,
      escrowPublic
    });
  } catch (err) {
    const status = err.response?.status;
    if (status === 404) {
      return res.status(200).json({
        hasTrustline: false,
        unfundedAccount: true,
        message: "Account not yet activated on Pi Testnet (needs at least 1 Test-Pi)."
      });
    }
    console.error("trustline", err);
    return res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
