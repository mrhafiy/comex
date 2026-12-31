// Sends CMXGOLD to a customer's wallet. Returns the transaction hash, or "" when the wallet
// isn't ready to hold it (the gold then stays on our books until staff send it).
async function sendGold(wallet, cmx) {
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
  if (!hasTrust) return "";

  const distAccount = await server.loadAccount(distKeypair.publicKey());
  const tx = new StellarSdk.TransactionBuilder(distAccount, { fee: "100000", networkPassphrase: "Pi Testnet" })
    .addOperation(StellarSdk.Operation.payment({ destination: wallet, asset: cmxGold, amount: String(cmx) }))
    .setTimeout(30)
    .build();
  tx.sign(distKeypair);
  return (await server.submitTransaction(tx)).hash;
}

module.exports = { sendGold };
