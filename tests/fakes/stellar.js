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

// One assignment per name, so both require() and import() see every export.
exports.sent = sent;
exports.BASE_FEE = "100";
exports.TransactionBuilder = TransactionBuilder;
exports.Horizon = { Server };
exports.Keypair = { fromSecret: () => ({ publicKey: () => "GDIST" }), random: () => ({ publicKey: () => "GRAND" }) };
exports.Asset = class { constructor(code, issuer) { this.code = code; this.issuer = issuer; } };
exports.Operation = { payment: (o) => o };
exports.Memo = { text: (t) => t };
exports.Contract = class { call() { return {}; } };
exports.Address = class { toScVal() { return {}; } };
exports.nativeToScVal = (v) => v;
exports.scValToNative = (v) => v;
exports.rpc = { Server: class {}, Api: { isSimulationSuccess: () => false } };
