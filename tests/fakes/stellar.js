// Test stand-in for @stellar/stellar-sdk: records gold transfers instead of sending them.
const sent = [];

class TransactionBuilder {
  constructor() { this.ops = []; }
  addOperation(op) { this.ops.push(op); return this; }
  addMemo() { return this; }
  setTimeout() { return this; }
  build() { const ops = this.ops; return { ops, sign() {} }; }
}

class Server {
  async loadAccount() {
    return { balances: [{ asset_code: "CMXGOLD", asset_issuer: process.env.ISSUER_PUBLIC }] };
  }
  async submitTransaction(tx) {
    for (const op of tx.ops) sent.push({ to: op.destination, amount: Number(op.amount) });
    return { hash: "hash" + sent.length };
  }
}

// The pass contract. `send` and `result` let a test break an issue part-way.
// `balance` is what the chain says a wallet holds; null means the chain can't be read.
const pass = { send: "PENDING", result: "SUCCESS", mints: 0, built: 0, balance: null, txs: new Map() };
// The subscription contract: services by ID, and every subscription.
const subs = { services: {}, list: [] };
class RpcServer {
  async getAccount() { return {}; }
  async prepareTransaction(tx) {
    const hash = Buffer.from("pass" + ++pass.built);
    return { ...tx, sign() {}, hash: () => hash };
  }
  async sendTransaction(tx) {
    if (pass.send === "ERROR") return { status: "ERROR" };
    const hash = tx.hash().toString("hex");
    if (pass.result === "SUCCESS") pass.txs.set(hash, { status: "SUCCESS", returnValue: ++pass.mints });
    if (pass.result === "FAILED") pass.txs.set(hash, { status: "FAILED" });
    return { status: "PENDING", hash };
  }
  async simulateTransaction(tx) {
    const op = tx.ops?.[0];
    const answer = (v) => (v === undefined ? {} : { ok: true, result: { retval: v } });
    if (op?.fn === "get_service") return answer(subs.services[Number(op.args[0])]);
    if (op?.fn === "get_subscriber_subs") return answer(subs.list.filter((s) => s.subscriber === op.args[0]));
    if (op?.fn === "get_merchant_subs") return answer(subs.list.filter((s) => s.service_id === Number(op.args[1])));
    return pass.balance === null ? {} : { ok: true, result: { retval: pass.balance } };
  }
  async getTransaction(hash) { return pass.txs.get(hash) || { status: "NOT_FOUND" }; }
}

// One assignment per name, so both require() and import() see every export.
exports.sent = sent;
exports.BASE_FEE = "100";
exports.TransactionBuilder = TransactionBuilder;
exports.Horizon = { Server };
exports.Keypair = { fromSecret: () => ({ publicKey: () => "GDIST" }), random: () => ({ publicKey: () => "GRAND" }) };
exports.Asset = class { constructor(code, issuer) { this.code = code; this.issuer = issuer; } };
exports.Operation = { payment: (o) => o };
exports.Memo = { text: (t) => t };
exports.Contract = class { call(fn, ...args) { return { fn, args }; } };
exports.Address = class { constructor(a) { this.a = a; } toScVal() { return this.a; } };
exports.nativeToScVal = (v) => v;
exports.scValToNative = (v) => v;
exports.rpc = { Server: RpcServer, Api: { isSimulationSuccess: (s) => Boolean(s?.ok) } };
exports.pass = pass;
exports.subs = subs;
