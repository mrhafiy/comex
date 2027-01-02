const horizonUrl = "https://api.testnet." + "minepi" + ".com";

// Whether a wallet can receive CMXGOLD: true, false, or null when it can't be checked just now.
async function canHoldGold(wallet) {
  const StellarSdk = require("@stellar/stellar-sdk");
  const server = new StellarSdk.Horizon.Server(horizonUrl);
  try {
    const account = await server.loadAccount(wallet);
    return (account.balances || []).some(
      (b) => b.asset_code === "CMXGOLD" && b.asset_issuer === process.env.ISSUER_PUBLIC
    );
  } catch (err) {
    if (err.response?.status === 404) return false; // not activated yet
    console.error("wallet check", err.message);
    return null;
  }
}

// Sends CMXGOLD to a customer's wallet. Returns the transaction hash, or "" when the wallet
// isn't ready to hold it (the gold then stays on our books until staff send it).
async function sendGold(wallet, cmx) {
  if (!(await canHoldGold(wallet))) return "";

  const StellarSdk = require("@stellar/stellar-sdk");
  const server = new StellarSdk.Horizon.Server(horizonUrl);
  const distKeypair = StellarSdk.Keypair.fromSecret(process.env.DIST_SECRET);
  const cmxGold = new StellarSdk.Asset("CMXGOLD", process.env.ISSUER_PUBLIC);
  const distAccount = await server.loadAccount(distKeypair.publicKey());
  const tx = new StellarSdk.TransactionBuilder(distAccount, { fee: "100000", networkPassphrase: "Pi Testnet" })
    .addOperation(StellarSdk.Operation.payment({ destination: wallet, asset: cmxGold, amount: String(cmx) }))
    .setTimeout(30)
    .build();
  tx.sign(distKeypair);
  return (await server.submitTransaction(tx)).hash;
}

module.exports = { sendGold, canHoldGold };
