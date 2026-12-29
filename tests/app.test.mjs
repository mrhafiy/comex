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
let calls, said, server, paid, sent;
const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) };
globalThis.window = {
  Pi: {
    createPayment: async (data, on) => {
      paid = data;
      await on.onReadyForServerApproval("p1");
      await on.onReadyForServerCompletion("p1", "tx1");
    }
  }
};
globalThis.fetch = async (path, options = {}) => {
  const method = options.method || "GET";
  calls.push(method + " " + path);
  if (options.body) sent[path] = JSON.parse(options.body);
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
  sent = {};
  paid = null;
  saved.clear();
  said = [];
  server = () => [200, { order_code: "CMX-1", orders: [] }];
  session.piReady = true;
  session.pioneer = "alice";
  session.wallet = WALLET;
  trade.tradeSide = "BUY";
  trade.buyQty = 10;
  market.unitUsd = 1.17;
  market.piUsdRate = 1;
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
  // The price is read again, past any stored copy, before money moves.
  assert.match(calls[0], /^GET \/api\/vault\?now=\d+$/);
  assert.deepEqual(calls.slice(1), ["POST /api/payment", "POST /api/payment", "POST /api/orders", "GET /api/orders"]);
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

test("nothing is charged if the gold price moved since it was shown", async () => {
  server = (method, path) => [200, path.startsWith("/api/vault") ? { usdPerToken: 1.3, goldUsdPerGram: 130 } : {}];
  await trade.handleBuy();
  assert.equal(paid, null);
  assert.match(said.at(-1), /nothing was charged/);
  assert.equal(market.unitUsd, 1.3);

  market.unitUsd = 1.17;
  shop.shopPayMode = "DIRECT_ORDER";
  await shop.handleShopCheckout();
  assert.equal(paid, null);
  assert.match(said.at(-1), /nothing was charged/);
});

test("nothing is charged if Pi fell, or if there is no Pi price", async () => {
  const vault = (piUsdRate) => (method, path) => [200, path.startsWith("/api/vault") ? { usdPerToken: 1.17, piUsdRate } : {}];
  server = vault(0.9);
  await trade.handleBuy();
  assert.equal(paid, null);
  assert.match(said.at(-1), /nothing was charged/);

  server = vault(0);
  await trade.handleBuy();
  assert.equal(paid, null);
  assert.match(said.at(-1), /Pi price isn't available/);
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

// The tests below pin money-handling details that a rewrite of the stores has dropped before.
const DEPOSIT = "c".repeat(64);

test("redeeming sends the vault transfer along with the fee payment", async () => {
  shop.shopPayMode = "REDEEM_CMX";
  shop.redeemRef = DEPOSIT;
  await shop.handleShopCheckout();
  assert.equal(paid.metadata.deposit, DEPOSIT);
  assert.equal(paid.metadata.wallet, WALLET);
  assert.equal(sent["/api/orders"].deposit_tx_hash, DEPOSIT);
});

test("selling back keeps the customer's payout details on the order", async () => {
  trade.tradeSide = "SELL";
  trade.p2pDepositTx = DEPOSIT;
  trade.payoutNote = "DuitNow 012-345";
  await trade.handleBuy();
  assert.match(sent["/api/orders"].item_label, /DuitNow 012-345/);
});

test("an order held for checking is never called confirmed", async () => {
  server = (method, path) => (path === "/api/orders" && method === "POST" ? [200, { order_code: "CMX-2", status: "held" }] : [200, {}]);
  const plan = { serviceId: 664, piMonthly: 10, gramsMonthly: 0.1, cmxMonthly: 10 };
  const actions = {
    buy: () => trade.handleBuy(),
    sell: () => ((trade.tradeSide = "SELL"), (trade.p2pDepositTx = DEPOSIT), trade.handleBuy()),
    shop: () => ((shop.shopPayMode = "DIRECT_ORDER"), shop.handleShopCheckout()),
    autoSave: () => trade.handleSubscribe(plan)
  };
  for (const [name, run] of Object.entries(actions)) {
    said = [];
    await run();
    assert.match(said.at(-1), /check/i, name);
    assert.doesNotMatch(said.at(-1), /confirmed|active/i, name);
  }
});

test("a partner store pickup PIN is kept on the customer's device", async () => {
  server = (method, path) =>
    path === "/api/vendors" && method === "POST"
      ? [200, { handover_pin: "482913", order_code: "ESC-1" }]
      : [200, { order_code: "CMX-1", status: "created", orders: [] }];
  shop.selectedPiece = { id: "ring", name: "Ring", cmx: 10, grams: 0.1, fee: 1, vendor_id: 7 };
  shop.shopPayMode = "DIRECT_ORDER";
  await shop.handleShopCheckout();
  assert.match(saved.get("cmx_escrow_pins"), /482913/);
  assert.match(said.at(-1), /482913/);
});

const screen = (name) => readFileSync(new URL("components/" + name, src), "utf8");

test("choosing a display currency reloads the exchange rate", () => {
  assert.match(screen("BuyTab.svelte"), /onchange=\{\(c\) => market\.loadVault\(c\)\}/);
  assert.doesNotMatch(screen("BuyTab.svelte"), /bind:value=\{market\.localCcy\}/);
});

test("the business types on screen are the ones the server prices", () => {
  const server = readFileSync(new URL("../api/vendors.js", import.meta.url), "utf8");
  for (const [, type] of server.matchAll(/vendorType === "(\w+)"/g)) assert.match(screen("VendorTab.svelte"), new RegExp(`value: "${type}"`));
});

test("a list that could not load says so instead of looking empty", async () => {
  const { orderStore, offers } = app;
  server = () => [0];
  await orderStore.loadOrders();
  await offers.loadP2p();
  assert.deepEqual([orderStore.failed, offers.failed, orderStore.loading, offers.loading], [true, true, false, false]);
  server = () => [200, { orders: [], listings: [] }];
  await orderStore.loadOrders();
  await offers.loadP2p();
  assert.deepEqual([orderStore.failed, offers.failed], [false, false]);
});

test("delivery adds the chosen courier's fee to the payment", async () => {
  shop.shopPayMode = "DIRECT_ORDER";
  await shop.handleShopCheckout();
  const pickup = paid.amount;
  assert.equal(paid.metadata.courier, undefined);

  Object.assign(session, { custName: "A", custPhone: "1", custAddr: "B" });
  shop.fulfillMode = "DELIVERY";
  await shop.handleShopCheckout();
  assert.equal(paid.metadata.courier, shop.courierId);
  assert.ok(paid.amount > pickup);
  shop.fulfillMode = "COUNTER_PICKUP";
});
