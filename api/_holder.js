// Who holds a Genesis pass. Our record says which wallet each pass went to;
// the pass contract says whether that wallet still holds one.
const NET_PASS = process.env.PI_NETWORK_PASSPHRASE || "Pi Testnet";
const IS_TESTNET = NET_PASS !== "Pi Network";
const RPC_URL = "https://" + ["rpc", IS_TESTNET ? "testnet" : "mainnet", "minepi", "com"].join(".");
const CACHE_MS = Number(process.env.HOLDER_CACHE_MS ?? 60000);
const seen = new Map();

// The number of passes a wallet holds, or null when the chain can't be read.
async function balanceOnChain(wallet) {
  const contractId = process.env.GENESIS_314K_CONTRACT_ID;
  if (!contractId) return null;
  const cached = seen.get(wallet);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.n;
  let timer;
  try {
    const { rpc, Contract, Keypair, TransactionBuilder, Address, scValToNative } = require("@stellar/stellar-sdk");
    const dummy = Keypair.random().publicKey();
    const account = { accountId: () => dummy, sequenceNumber: () => "0", incrementSequenceNumber: () => {} };
    const tx = new TransactionBuilder(account, { fee: "100", networkPassphrase: NET_PASS })
      .addOperation(new Contract(contractId).call("wafer_balance_of", new Address(wallet).toScVal()))
      .setTimeout(30).build();
    const late = new Promise((resolve) => { timer = setTimeout(resolve, 3000, null); });
    const sim = await Promise.race([new rpc.Server(RPC_URL).simulateTransaction(tx), late]);
    if (!sim || !rpc.Api.isSimulationSuccess(sim) || !sim.result) return null;
    const n = Number(scValToNative(sim.result.retval));
    seen.set(wallet, { at: Date.now(), n });
    return n;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// If the chain can't be read, the record stands: a holder never loses perks to an outage.
const stillHeld = async (wallet) => (await balanceOnChain(wallet)) !== 0;

// Pass numbers this person bought and still holds.
async function passesOf(sql, uid) {
  if (!sql || !uid) return [];
  const rows = await sql`SELECT token_id, wallet_pubkey FROM genesis_mints WHERE pi_uid = ${uid} ORDER BY token_id LIMIT 20`;
  const held = await Promise.all(rows.map((r) => stillHeld(r.wallet_pubkey)));
  return rows.filter((_, i) => held[i]).map((r) => Number(r.token_id));
}

const isHolder = async (sql, uid) => (await passesOf(sql, uid)).length > 0;

async function walletHoldsPass(sql, wallet) {
  const rows = await sql`SELECT 1 AS ok FROM genesis_mints WHERE wallet_pubkey = ${wallet} LIMIT 1`;
  return rows.length > 0 && (await stillHeld(wallet));
}

module.exports = { NET_PASS, IS_TESTNET, RPC_URL, passesOf, isHolder, walletHoldsPass };
