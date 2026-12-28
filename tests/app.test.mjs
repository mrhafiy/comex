import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks, stripTypeScriptTypes } from "node:module";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const live = (src) =>
  src.replace(/^([ \t]*)(\w+) = \$derived\(([\s\S]*?)\);$/gm, "$1get $2() { return $3; }");
globalThis.$state = (v) => v;

registerHooks({
  resolve(spec, ctx, next) {
    if (spec.startsWith(".")) {
      for (const ext of [".ts", ".svelte.ts"]) {
        const url = new URL(spec + ext, ctx.parentURL);
        if (existsSync(fileURLToPath(url))) return { url: url.href, shortCircuit: true };
      }
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url.endsWith(".json")) {
      return { format: "module", source: "export default " + readFileSync(fileURLToPath(url), "utf8"), shortCircuit: true };
    }
    if (url.endsWith(".ts")) {
      return { format: "module", source: stripTypeScriptTypes(live(readFileSync(fileURLToPath(url), "utf8"))), shortCircuit: true };
    }
    return next(url, ctx);
  }
});

const WALLET = "G" + "A".repeat(55);
let calls, said, server;
globalThis.localStorage = { getItem: () => null, setItem() {} };
globalThis.window = {
  Pi: {
    createPayment: async (_data, on) => {
      await on.onReadyForServerApproval("p1");
      await on.onReadyForServerCompletion("p1", "tx1");
    }
  }
};
globalThis.fetch = async (path, options = {}) => {
  const method = options.method || "GET";
  calls.push(method + " " + path);
  const [status, data] = server(method, path);
  if (!status) throw new Error("offline");
  return { ok: status < 300, status, json: async () => data };
};

const src = new URL("../src/", import.meta.url);
const STORES = { ui: "ui", session: "session", market: "market", orderStore: "orders", team: "team", offers: "offers", shop: "shop", trade: "trade" };
const app = {};
for (const [name, file] of Object.entries(STORES)) {
  app[name] = (await import(new URL(`stores/${file}.svelte.ts`, src)))[name];
}
const { ui, session, market, shop, trade } = app;
ui.notify = (message) => said.push(message);

beforeEach(() => {
  calls = [];
  said = [];
  server = () => [200, { order_code: "CMX-1", orders: [] }];
  session.piReady = true;
  session.pioneer = "alice";
  session.wallet = WALLET;
  trade.tradeSide = "BUY";
  trade.buyQty = 10;
});

test("every screen uses only things that exist and are imported", () => {
  const screens = ["App.svelte", ...readdirSync(new URL("components/", src)).map((f) => "components/" + f)].filter((f) => f.endsWith(".svelte"));
  const problems = [];
  for (const screen of screens) {
    const text = readFileSync(new URL(screen, src), "utf8").replace(/<style[\s\S]*?<\/style>/g, "");
    const imported = new Set([...text.matchAll(/^\s*import \{([^}]*)\} from/gm)].flatMap((m) => m[1].split(",").map((n) => n.trim())));
    const code = text.replace(/^\s*import .*$/gm, "");
    for (const [, name, member] of code.matchAll(/(?<![\w."/-])(ui|session|market|orderStore|team|offers|shop|trade)\.([A-Za-z_]\w*)/g)) {
      if (member === "svelte") continue;
      if (!imported.has(name)) problems.push(`${screen}: ${name} is not imported`);
      else if (!(member in app[name])) problems.push(`${screen}: ${name}.${member} does not exist`);
    }
  }
  assert.deepEqual([...new Set(problems)], []);
});

test("buying gold takes the payment, saves the order and refreshes the list", async () => {
  await trade.handleBuy();
  assert.deepEqual(calls, ["POST /api/payment", "POST /api/payment", "POST /api/orders", "GET /api/orders"]);
  assert.match(said.at(-1), /CMX-1 confirmed/);
});

test("a paid order that could not be saved tells the customer to contact us", async () => {
  server = (method, path) => (path === "/api/orders" && method === "POST" ? [0] : [200, {}]);
  await trade.handleBuy();
  assert.match(said.at(-1), /payment went through/);

  shop.shopPayMode = "DIRECT_ORDER";
  await shop.handleShopCheckout();
  assert.match(said.at(-1), /payment went through/);
});

test("a dropped connection gives a plain message and changes nothing", async () => {
  server = () => [0];
  session.trustInfo = null;
  const price = market.unitUsd;
  await session.checkTrustline();
  await market.loadVault();
  assert.deepEqual(said, ["No connection. Please check your internet and try again."]);
  assert.equal(session.trustInfo, null);
  assert.equal(market.unitUsd, price);
});

test("a manager sees the desk, a customer does not", () => {
  session.userRole = "MANAGER";
  assert.equal(session.isAdmin, true);
  session.userRole = "USER";
  assert.equal(session.isAdmin, false);
});
