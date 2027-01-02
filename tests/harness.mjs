import { registerHooks, createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, "..");
const API_DIR = process.env.API_DIR || path.join(root, "api");

process.env.TEST_PG_URL ||= "postgresql://postgres@localhost:5432/comex_test";
Object.assign(process.env, {
  DATABASE_URL: "test",
  ADMIN_PI_USERNAME: "boss",
  PI_API_KEY: "test-key",
  ISSUER_PUBLIC: "GISSUER",
  DIST_SECRET: "SDIST",
  DIST_PUBLIC: "GDIST",
  ENCRYPTION_SECRET: "test-secret",
  GENESIS_314K_CONTRACT_ID: "CCONTRACT",
  SOROBAN_POLL_MS: "1",
  HOLDER_CACHE_MS: "0",
  SUB_CACHE_MS: "0"
});
// A fixed Pi rate, so prices in these tests don't depend on exchanges.
process.env.PI_USD_RATE = "1";

const fakes = {
  "@neondatabase/serverless": pathToFileURL(path.join(here, "fakes/neon.js")).href,
  "@stellar/stellar-sdk": pathToFileURL(path.join(here, "fakes/stellar.js")).href
};
registerHooks({
  resolve(specifier, context, next) {
    return fakes[specifier] ? { url: fakes[specifier], shortCircuit: true } : next(specifier, context);
  }
});

const require = createRequire(import.meta.url);
const db = require("./fakes/neon.js");
export const sent = require("./fakes/stellar.js").sent;
export const pass = require("./fakes/stellar.js").pass;
export const subs = require("./fakes/stellar.js").subs;

// ---- outside world -------------------------------------------------------
export const GOLD_USD_PER_GRAM = 117.05;
export const payments = new Map();
export const deposits = new Map();

export const wallet = (letter) => "G" + letter.repeat(55);
/** Set chain.down to make the blockchain unreadable. */
export const chain = { down: false };

const reply = (status, data) => ({ ok: status < 300, status, json: async () => data });

globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url);
  if (u.pathname === "/v2/me") {
    const name = opts.headers.Authorization.replace("Bearer t-", "");
    return reply(200, { username: name, uid: "uid-" + name });
  }
  const pay = u.pathname.match(/^\/v2\/payments\/([^/]+)(\/approve|\/complete)?$/);
  if (pay) {
    const p = payments.get(pay[1]);
    if (!p) return reply(404, { error: "payment_not_found" });
    if (pay[2] === "/approve") p.status.developer_approved = true;
    if (pay[2] === "/complete") {
      // Deliberately lenient: completing twice succeeds, so our own single-use guard is what gets tested.
      p.status.developer_completed = true;
      p.status.transaction_verified = true;
    }
    return reply(200, structuredClone(p));
  }
  if (u.hostname.includes("goldprice")) return reply(200, { items: [{ xauPrice: GOLD_USD_PER_GRAM * 31.1034768 }] });
  if (u.hostname.includes("okx")) return reply(200, { data: [{ last: "0.85" }] });
  if (u.hostname.includes("er-api")) return reply(200, { rates: { MYR: 4.45 } });
  const account = u.pathname.match(/^\/accounts\/(G[A-Z2-7]{55})\/transactions$/);
  if (account) {
    if (chain.down) return reply(503, {});
    const records = [...deposits]
      .filter(([, d]) => d.op.to === account[1])
      .map(([hash, d]) => ({ hash, successful: true, memo: d.memo }));
    return reply(200, { _embedded: { records } });
  }
  const dep = u.pathname.match(/^\/transactions\/([a-f0-9]{64})(\/operations)?$/i);
  if (dep) {
    const d = deposits.get(dep[1].toLowerCase());
    if (!d) return reply(404, {});
    return reply(200, dep[2] ? { _embedded: { records: [d.op] } } : { successful: true, memo: d.memo });
  }
  throw new Error("Unexpected request: " + url);
};

export function addPayment(id, user, amount, metadata) {
  payments.set(id, {
    identifier: id,
    user_uid: "uid-" + user,
    amount,
    metadata,
    direction: "user_to_app",
    status: { developer_approved: false, transaction_verified: false, developer_completed: false, cancelled: false, user_cancelled: false },
    transaction: { txid: "tx-" + id, verified: true }
  });
}

const { depositNote } = require("../api/_lib/auth.js");

// A transfer into the vault, carrying the note that belongs to `user`.
export function addDeposit(hash, from, amount, user) {
  const op = { type: "payment", from, to: "GDIST", asset_code: "CMXGOLD", asset_issuer: "GISSUER", amount: String(amount) };
  deposits.set(hash, { op, memo: user ? depositNote(user) : "" });
}

// Pi sent from one wallet straight to another.
export function addPiPayment(hash, from, to, amount, note) {
  deposits.set(hash, { op: { type: "payment", from, to, asset_type: "native", amount: String(amount) }, memo: note });
}

// ---- database ------------------------------------------------------------
export function resetDb() {
  // This wipes the whole database, so refuse anything that is not clearly a test one.
  const name = process.env.TEST_PG_URL.split("?")[0].split("/").pop();
  if (!/_(test|review)$/.test(name)) throw new Error("Refusing to reset database: " + name);
  db.run("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  const migrations = path.join(root, "db/migrations");
  const files = [path.join(root, "schema.sql")].concat(
    readdirSync(migrations).filter((f) => f.endsWith(".sql")).sort().map((f) => path.join(migrations, f))
  );
  db.run(files.map((f) => readFileSync(f, "utf8")).join("\n"));
  sent.length = 0;
  Object.assign(pass, { send: "PENDING", result: "SUCCESS", mints: 0, built: 0, balance: null });
  pass.txs.clear();
  subs.services = {};
  subs.list = [];
  payments.clear();
  deposits.clear();
  chain.down = false;
}

export const sql = db.neon();

// ---- calling a serverless function ---------------------------------------
let visitor = 0; // each call comes from its own address, so rate limits do not mix tests up
export async function call(name, { method = "POST", body = {}, user = null, headers = {}, query = {} } = {}) {
  const file = path.join(API_DIR, name + ".js");
  if (!existsSync(file)) throw new Error("No such endpoint: " + name);
  const handler = require(file);
  const out = { status: 200, body: null };
  const res = {
    setHeader() {},
    status(code) { out.status = code; return res; },
    json(data) { out.body = data; return res; },
    end() { return res; }
  };
  const auth = user ? { authorization: "Bearer t-" + user } : {};
  await handler({ method, body, query, headers: { "x-real-ip": "test-" + ++visitor, ...auth, ...headers } }, res);
  return out;
}
