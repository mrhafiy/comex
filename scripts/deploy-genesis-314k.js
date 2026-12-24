const fs = require("fs");
const crypto = require("crypto");
const {
  Keypair, TransactionBuilder, Operation, Contract,
  Address, nativeToScVal, scValToNative, rpc, hash
} = require("@stellar/stellar-sdk");

const RPC_URL = "https://" + ["rpc", "testnet", "minepi", "com"].join(".");
const NET_PASS = "Pi Testnet";
const WASM_PATH = "contracts/genesis_314k/target/wasm32v1-none/release/comex_genesis_314k.wasm";

async function sendTx(server, kp, op) {
  const acct = await server.getAccount(kp.publicKey());
  const built = new TransactionBuilder(acct, { fee: "100000", networkPassphrase: NET_PASS })
    .addOperation(op).setTimeout(60).build();
  const prep = await server.prepareTransaction(built);
  prep.sign(kp);
  const sent = await server.sendTransaction(prep);
  if (sent.status === "ERROR") throw new Error("TX_ERROR: " + JSON.stringify(sent));
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 1500));
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") return res;
    if (res.status === "FAILED") throw new Error("TX_FAILED: " + sent.hash);
  }
  throw new Error("TX_TIMEOUT: " + sent.hash);
}

(async () => {
  const secret = process.env.DIST_SECRET || process.env.ISSUER_SECRET;
  if (!secret) throw new Error("Missing ISSUER_SECRET or DIST_SECRET in .env");
  const kp = Keypair.fromSecret(secret);
  const server = new rpc.Server(RPC_URL);
  const wasm = fs.readFileSync(WASM_PATH);
  const wasmHash = hash(wasm);

  console.log("1. Uploading WASM (" + wasm.length + " bytes) as", kp.publicKey());
  await sendTx(server, kp, Operation.uploadContractWasm({ wasm }));
  console.log("   WASM Hash:", wasmHash.toString("hex"));

  console.log("2. Instantiating ComexGenesis314k contract...");
  const salt = crypto.randomBytes(32);
  const createRes = await sendTx(server, kp, Operation.createCustomContract({
    address: new Address(kp.publicKey()),
    wasmHash,
    salt
  }));
  const contractId = scValToNative(createRes.returnValue);
  console.log("   Deployed GENESIS_314K_CONTRACT_ID:", contractId);

  console.log("3. Calling init_nft(admin, min_cmxgold=0)...");
  const contract = new Contract(contractId);
  await sendTx(server, kp, contract.call(
    "init_nft",
    new Address(kp.publicKey()).toScVal(),
    nativeToScVal(0, { type: "i128" })
  ));

  const envTxt = fs.readFileSync(".env", "utf8");
  const line = "GENESIS_314K_CONTRACT_ID=" + contractId;
  fs.writeFileSync(".env", envTxt.includes("GENESIS_314K_CONTRACT_ID=")
    ? envTxt.replace(/GENESIS_314K_CONTRACT_ID=.*/g, line)
    : envTxt.trimEnd() + "\n" + line + "\n");
  console.log("4. Saved GENESIS_314K_CONTRACT_ID to .env!");
})();
