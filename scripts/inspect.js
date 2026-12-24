const StellarSdk = require("@stellar/stellar-sdk");

const RPC_URL = "https://api.testnet." + "minepi" + ".com";
const server = new StellarSdk.Horizon.Server(RPC_URL);

const getIssuerPub = () =>
  process.env.ISSUER_PUBLIC || StellarSdk.Keypair.fromSecret(process.env.ISSUER_SECRET).publicKey();

const getDistPub = () =>
  process.env.DIST_PUBLIC || StellarSdk.Keypair.fromSecret(process.env.DIST_SECRET).publicKey();

async function checkBalances() {
  for (const [role, pub] of [["ISSUER", getIssuerPub()], ["DIST", getDistPub()]]) {
    const acc = await server.loadAccount(pub);
    console.log(`\n=== ${role} (${pub}) ===`);
    console.table(acc.balances);
  }
}

async function checkSupply() {
  const issuerPub = getIssuerPub();
  const res = await server.assets().forCode("CMXGOLD").forIssuer(issuerPub).call();
  console.log("\n=== CMXGOLD Asset Registry ===");
  console.dir(res.records[0] || "Asset not found", { depth: null });
}

async function checkTxs(limit = 5) {
  const distPub = getDistPub();
  const res = await server.transactions().forAccount(distPub).order("desc").limit(Number(limit)).call();
  console.log(`\n=== Last ${limit} Distributor Transactions ===`);
  console.table(
    res.records.map((tx) => ({
      hash: tx.hash,
      successful: tx.successful,
      fee_stroops: tx.fee_charged,
      ops: tx.operation_count,
      memo: tx.memo || "-",
      created_at: tx.created_at,
    }))
  );
}

async function checkOps(limit = 10) {
  const distPub = getDistPub();
  const res = await server.operations().forAccount(distPub).order("desc").limit(Number(limit)).call();
  console.log(`\n=== Last ${limit} Distributor Operations ===`);
  console.table(
    res.records.map((op) => ({
      id: op.id,
      type: op.type,
      asset: op.asset_code || "PI",
      amount: op.amount || op.starting_balance || "-",
      from: op.from ? op.from.slice(0, 8) + "..." : "-",
      to: op.to ? op.to.slice(0, 8) + "..." : "-",
    }))
  );
}

async function checkTxHash(hash) {
  if (!hash) throw new Error("Provide a transaction hash: node --env-file=.env scripts/inspect.js tx <HASH>");
  const tx = await server.transactions().transaction(hash).call();
  console.log("\n=== Transaction Details ===");
  console.log({
    hash: tx.hash,
    ledger: tx.ledger_attr,
    successful: tx.successful,
    fee_charged: tx.fee_charged,
    memo: tx.memo,
    created_at: tx.created_at,
  });
}

async function checkSecurity() {
  const issuerPub = getIssuerPub();
  const acc = await server.loadAccount(issuerPub);
  console.log("\n=== Issuer Security & Flags ===");
  console.log("Flags:", acc.flags);
  console.log("Thresholds:", acc.thresholds);
  console.table(acc.signers);
}

async function checkUserWallet(address) {
  if (!address) throw new Error("Provide a Pi wallet public address: node --env-file=.env scripts/inspect.js user <G...>");
  const issuerPub = getIssuerPub();
  const acc = await server.loadAccount(address);
  const goldBal = acc.balances.find((b) => b.asset_code === "CMXGOLD" && b.asset_issuer === issuerPub);
  console.log(`\n=== User Wallet (${address}) ===`);
  console.log("CMXGOLD Trustline Active:", Boolean(goldBal));
  if (goldBal) {
    console.log("CMXGOLD Balance:", goldBal.balance, "| Limit:", goldBal.limit);
  }
  console.table(acc.balances);
}

(async () => {
  const [, , cmd = "balances", arg] = process.argv;
  try {
    switch (cmd) {
      case "balances":
        await checkBalances();
        break;
      case "supply":
        await checkSupply();
        break;
      case "txs":
        await checkTxs(arg || 5);
        break;
      case "ops":
        await checkOps(arg || 10);
        break;
      case "tx":
        await checkTxHash(arg);
        break;
      case "security":
        await checkSecurity();
        break;
      case "user":
        await checkUserWallet(arg);
        break;
      default:
        console.log("Usage: node --env-file=.env scripts/inspect.js [balances|supply|txs|ops|tx <HASH>|security|user <G...>]");
    }
  } catch (err) {
    console.error("Error:", err.response?.data || err.message);
    process.exit(1);
  }
})();
