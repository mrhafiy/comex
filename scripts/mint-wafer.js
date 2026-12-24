const fs = require("fs");
const {
  Keypair, TransactionBuilder, Contract, Address,
  nativeToScVal, scValToNative, rpc
} = require("@stellar/stellar-sdk");

const RPC_URL = "https://" + ["rpc", "testnet", "minepi", "com"].join(".");
const NET_PASS = "Pi Testnet";

(async () => {
  const contractId = process.env.GENESIS_314K_CONTRACT_ID;
  const kp = Keypair.fromSecret(process.env.DIST_SECRET);
  const recipient = process.argv[2] || kp.publicKey();
  const server = new rpc.Server(RPC_URL);
  const contract = new Contract(contractId);

  console.log("1. Minting Genesis Wafer to", recipient, "on", contractId);
  const acct = await server.getAccount(kp.publicKey());
  const built = new TransactionBuilder(acct, { fee: "100000", networkPassphrase: NET_PASS })
    .addOperation(contract.call("mint_wafer", new Address(recipient).toScVal()))
    .setTimeout(60).build();
  const prep = await server.prepareTransaction(built);
  prep.sign(kp);
  const sent = await server.sendTransaction(prep);
  if (sent.status === "ERROR") throw new Error("TX_ERROR: " + JSON.stringify(sent));

  let tokenId;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 1500));
    const res = await server.getTransaction(sent.hash);
    if (res.status === "SUCCESS") { tokenId = scValToNative(res.returnValue); break; }
    if (res.status === "FAILED") throw new Error("TX_FAILED: " + sent.hash);
  }
  console.log("   Minted Token ID:", tokenId, "(Tx:", sent.hash + ")");

  const simAcct = { accountId: () => kp.publicKey(), sequenceNumber: () => "0", incrementSequenceNumber: () => {} };
  const svgTx = new TransactionBuilder(simAcct, { fee: "100", networkPassphrase: NET_PASS })
    .addOperation(contract.call("wafer_svg_bytes", nativeToScVal(tokenId, { type: "u32" })))
    .setTimeout(30).build();
  const sim = await server.simulateTransaction(svgTx);
  const svgStr = Buffer.from(scValToNative(sim.result.retval)).toString("utf8");
  fs.writeFileSync("/tmp/pi_testnet_wafer_0001.svg", svgStr);
  console.log("2. Fetched on-chain SVG (" + svgStr.length + " bytes) -> /tmp/pi_testnet_wafer_0001.svg");
})();
