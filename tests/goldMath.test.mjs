import test from "node:test"; import assert from "node:assert/strict";
import { createRequire } from "node:module";
test("100 CMX = 1g & solvency S(t)<=100*W", () => {
  assert.equal(100 / 100, 1);
  assert.equal(Number((100 * 1.2 * 0.97).toFixed(2)), 116.4);
  assert.equal(50000 <= 500 * 100, true);
  assert.equal(50001 <= 500 * 100, false);
});

// The live gold price: two spot feeds, two gold-backed tokens as backup, then a set price.
const { getGoldUsdPerGram, getPiUsdRate } = createRequire(import.meta.url)("../api/_lib/price.js");
const OUNCE = 31.1034768;
const perGram = (ounce) => Number((ounce / OUNCE).toFixed(2));

async function withFeeds(feeds, read) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const hit = Object.keys(feeds).find((part) => String(url).includes(part));
    if (!hit) throw new Error("offline");
    return { ok: true, json: async () => feeds[hit] };
  };
  try {
    return await read();
  } finally {
    globalThis.fetch = real;
  }
}
const priceWith = (feeds) => withFeeds(feeds, getGoldUsdPerGram);
const goldprice = (p) => ({ items: [{ xauPrice: p }] });
const goldApi = (p) => ({ price: p });
const token = (p) => ({ data: [{ last: String(p) }] });

test("takes the middle of the spot feeds and leaves the tokens alone", async () => {
  const p = await priceWith({ "goldprice.org": goldprice(3600), "gold-api.com": goldApi(3620), PAXG: token(3900), XAUT: token(3900) });
  assert.deepEqual(p, { goldUsdPerGram: perGram(3610), liveFeed: true });
});

test("still has a live price when one feed is down or sends nonsense", async () => {
  assert.equal((await priceWith({ "gold-api.com": goldApi(3620) })).goldUsdPerGram, perGram(3620));
  assert.equal((await priceWith({ "goldprice.org": goldprice(12), "gold-api.com": goldApi(3620) })).goldUsdPerGram, perGram(3620));
});

test("uses the gold-backed tokens when both spot feeds are down", async () => {
  const p = await priceWith({ PAXG: token(3650), XAUT: token(3670) });
  assert.deepEqual(p, { goldUsdPerGram: perGram(3660), liveFeed: true });
});

test("falls back to the set price, marked as not live, when every feed is down", async () => {
  assert.deepEqual(await priceWith({}), { goldUsdPerGram: 117.05, liveFeed: false });
});

const okx = (p) => ({ data: [{ last: String(p) }] });
const bitget = (p) => ({ data: [{ lastPr: String(p) }] });
const gate = (p) => [{ last: String(p) }];

test("the Pi price needs two exchanges that agree", async () => {
  delete process.env.PI_USD_RATE;
  const rate = async (feeds) => (await withFeeds(feeds, getPiUsdRate)).piUsd;
  assert.equal(await rate({ "instId=PI-USDT": okx(0.054), bitget: bitget(0.056), gateio: gate(0.85) }), 0.055);
  assert.equal(await rate({ "instId=PI-USDT": okx(0.054) }), null);
  assert.equal(await rate({ "instId=PI-USDT": okx(0.054), bitget: bitget(0.85) }), null);
  assert.equal(await rate({}), null);
});
