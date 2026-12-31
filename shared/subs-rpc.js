// Lazy-loaded Stellar SDK wrapper and cached Soroban RPC simulation helper.
const { RPC_TIMEOUT_MS } = require("./subs-config");

let sdkCache = null;
const serverCache = new Map();

function getSdk() {
  if (!sdkCache) sdkCache = require("@stellar/stellar-sdk");
  return sdkCache;
}

function getRpcServer(rpcUrl) {
  let server = serverCache.get(rpcUrl);
  if (!server) {
    const { rpc } = getSdk();
    server = new rpc.Server(rpcUrl);
    serverCache.set(rpcUrl, server);
  }
  return server;
}

const u64 = (n) => getSdk().nativeToScVal(BigInt(n), { type: "u64" });
const address = (w) => new (getSdk().Address)(w).toScVal();

/**
 * Simulates a read-only Soroban contract call with timeout protection.
 * Tries each method name in `names` until one succeeds.
 */
async function readContract({ contractId, rpcUrl, networkPassphrase, names, args, source, timeoutMs = RPC_TIMEOUT_MS }) {
  const { rpc, Contract, TransactionBuilder, scValToNative } = getSdk();
  const server = getRpcServer(rpcUrl);
  const account = {
    accountId: () => source,
    sequenceNumber: () => "0",
    incrementSequenceNumber: () => {}
  };

  for (const name of names) {
    const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase })
      .addOperation(new Contract(contractId).call(name, ...args()))
      .setTimeout(30)
      .build();
    let timer;
    const timeout = new Promise((resolve) => {
      timer = setTimeout(resolve, timeoutMs, null);
    });
    const sim = await Promise.race([server.simulateTransaction(tx), timeout]).finally(() => clearTimeout(timer));
    if (sim && rpc.Api.isSimulationSuccess(sim) && sim.result) {
      return scValToNative(sim.result.retval);
    }
  }
  throw new Error("contract read failed: " + names[0]);
}

module.exports = { getSdk, getRpcServer, u64, address, readContract };
