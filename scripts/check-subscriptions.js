// Shows what Pi's Subscription contract says about your services. It only reads: nothing is signed or charged.
//   node scripts/check-subscriptions.js                 services 663, 664 and 665
//   node scripts/check-subscriptions.js 700 701         other service IDs
//   node scripts/check-subscriptions.js G...            every service paying that wallet
const StellarSdk = require("@stellar/stellar-sdk");

const contractId = process.env.PI_SUB_CONTRACT_ID || "CCUF75B6W3HRJTJD6O7OXNI72HGJ7DERZ5MUNOMFMSK23ME5GUIKPFYV";
const rpcUrl = "https://rpc.testnet.minepi.com";
const networkPassphrase = "Pi Testnet";
const server = new StellarSdk.rpc.Server(rpcUrl);

async function read(method, ...args) {
  const source = StellarSdk.Keypair.random().publicKey();
  const tx = new StellarSdk.TransactionBuilder(new StellarSdk.Account(source, "0"), { fee: "100", networkPassphrase })
    .addOperation(new StellarSdk.Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build();
  const sim = await server.simulateTransaction(tx);
  if (!StellarSdk.rpc.Api.isSimulationSuccess(sim)) throw new Error(sim.error || "no answer");
  return StellarSdk.scValToNative(sim.result.retval);
}

const show = (s) =>
  console.log(`  ${s.service_id}  "${s.name}"  ${Number(s.price) / 1e7} π every ${Math.round(Number(s.period_secs) / 86400)} days  ${s.is_active ? "open" : "closed"}\n       pays ${s.merchant}`);

async function main() {
  const args = process.argv.slice(2);
  const wallet = args.find((a) => /^G[A-Z2-7]{55}$/.test(a));
  console.log("Services:");
  if (wallet) {
    const list = await read("get_merchant_services", new StellarSdk.Address(wallet).toScVal());
    if (!list.length) console.log("  none pay this wallet");
    list.forEach(show);
  } else {
    for (const id of args.length ? args : ["663", "664", "665"]) {
      try {
        show(await read("get_service", StellarSdk.nativeToScVal(BigInt(id), { type: "u64" })));
      } catch (err) {
        console.log(`  ${id}  not found (${String(err.message).split("\n")[0].slice(0, 120)})`);
      }
    }
  }
  try {
    const client = await StellarSdk.contract.Client.from({ contractId, rpcUrl, networkPassphrase });
    const text = (n) => (n instanceof Uint8Array ? Buffer.from(n).toString() : String(n));
    console.log("\nContract methods: " + client.spec.funcs().map((f) => text(typeof f.name === "function" ? f.name() : f.name)).join(", "));
  } catch (err) {
    console.log("\nCouldn't list the contract methods: " + err.message);
  }
}

main().catch((err) => {
  console.error("Couldn't read the contract:", err.message);
  process.exit(1);
});
