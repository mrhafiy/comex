require("dotenv").config();
const StellarSdk = require("@stellar/stellar-sdk");

const RPC_URL = ["https:/", "https://minepi.com"].join("/");
const server = new StellarSdk.Horizon.Server(RPC_URL);
const networkPassphrase = "Pi Testnet";

const issuer = StellarSdk.Keypair.fromSecret(process.env.ISSUER_SECRET);
const dist = StellarSdk.Keypair.fromSecret(process.env.DIST_SECRET);
const cmxGold = new StellarSdk.Asset("CMXGOLD", issuer.publicKey());

async function setupToken() {
  console.log("1. Creating trustline from Distributor to Issuer...");
  const distAccount = await server.loadAccount(dist.publicKey());
  const trustTx = new StellarSdk.TransactionBuilder(distAccount, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase,
  })
    .addOperation(StellarSdk.Operation.changeTrust({ asset: cmxGold, limit: "1000000" }))
    .setTimeout(30)
    .build();
  trustTx.sign(dist);
  await server.submitTransaction(trustTx);
  console.log("Trustline created!");

  console.log("2. Minting 10,000 CMXGOLD to Distributor...");
  const issuerAccount = await server.loadAccount(issuer.publicKey());
  const mintTx = new StellarSdk.TransactionBuilder(issuerAccount, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase,
  })
    .addOperation(
      StellarSdk.Operation.payment({
        destination: dist.publicKey(),
        asset: cmxGold,
        amount: "10000",
      })
    )
    .setTimeout(30)
    .build();
  mintTx.sign(issuer);
  const res = await server.submitTransaction(mintTx);
  console.log("Minted! Tx Hash:", res.hash);
}

setupToken().catch((err) => console.error(err.response?.data || err));
