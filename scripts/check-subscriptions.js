// Shows what Pi's Subscription contract says about your services. It only reads: nothing is signed or charged.
//   node scripts/check-subscriptions.js                 services 663, 664 and 665
//   node scripts/check-subscriptions.js 700 701         other service IDs
//   node scripts/check-subscriptions.js G...            every service paying that wallet
const {
  DEFAULT_RPC_URL,
  DEFAULT_NET_PASS,
  isWallet,
  stroopsToPi,
  getContractId
} = require("../shared/subs-config");
const { getSdk, u64, address, readContract } = require("../shared/subs-rpc");

const contractId = getContractId();
const rpcUrl = process.env.PI_RPC_URL || DEFAULT_RPC_URL;
const networkPassphrase = DEFAULT_NET_PASS;

const read = (method, ...args) =>
  readContract({
    contractId,
    rpcUrl,
    networkPassphrase,
    names: [method],
    args: () => args,
    source: getSdk().Keypair.random().publicKey()
  });

const show = (s) =>
  console.log(
    `  ${s.service_id}  "${s.name}"  ${stroopsToPi(s.price)} π every ${Math.round(Number(s.period_secs) / 86400)} days  ${s.is_active ? "open" : "closed"}\n       pays ${s.merchant}`
  );

async function main() {
  const args = process.argv.slice(2);
  const wallet = args.find(isWallet);
  console.log("Services:");
  if (wallet) {
    const list = await read("get_merchant_services", address(wallet));
    if (!list.length) console.log("  none pay this wallet");
    list.forEach(show);
  } else {
    for (const id of args.length ? args : ["663", "664", "665"]) {
      try {
        show(await read("get_service", u64(id)));
      } catch (err) {
        console.log(`  ${id}  not found (${String(err.message).split("\n")[0].slice(0, 120)})`);
      }
    }
  }
  try {
    const client = await getSdk().contract.Client.from({ contractId, rpcUrl, networkPassphrase });
    const text = (n) => (n instanceof Uint8Array ? Buffer.from(n).toString() : String(n));
    console.log(
      "\nContract methods: " +
        client.spec
          .funcs()
          .map((f) => text(typeof f.name === "function" ? f.name() : f.name))
          .join(", ")
    );
  } catch (err) {
    console.log("\nCouldn't list the contract methods: " + err.message);
  }
}

main().catch((err) => {
  console.error("Couldn't read the contract:", err.message);
  process.exit(1);
});
