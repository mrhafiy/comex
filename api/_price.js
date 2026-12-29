const OUNCE_GRAMS = 31.1034768;
// Used only when every feed is down.
const FALLBACK_GOLD_USD_PER_GRAM = 117.05;

// Spot prices come first. The gold-backed tokens (one token = one ounce) are only a backup,
// because they can drift a little from spot.
const SPOT = [
  ["https://data-asg.goldprice.org/dbXRates/USD", (d) => d?.items?.[0]?.xauPrice],
  ["https://api.gold-api.com/price/XAU", (d) => d?.price]
];
const BACKUP = [
  ["https://www.okx.com/api/v5/market/ticker?instId=PAXG-USDT", (d) => d?.data?.[0]?.last],
  ["https://www.okx.com/api/v5/market/ticker?instId=XAUT-USDT", (d) => d?.data?.[0]?.last]
];

// Pi's market price, from exchanges.
const PI = [
  ["https://www.okx.com/api/v5/market/ticker?instId=PI-USDT", (d) => d?.data?.[0]?.last, "OKX"],
  ["https://api.bitget.com/api/v2/spot/market/tickers?symbol=PIUSDT", (d) => d?.data?.[0]?.lastPr, "Bitget"],
  ["https://api.kraken.com/0/public/Ticker?pair=PIUSD", (d) => Object.values(d?.result || {})[0]?.c?.[0], "Kraken"],
  ["https://api.gateio.ws/api/v4/spot/tickers?currency_pair=PI_USDT", (d) => d?.[0]?.last, "Gate"],
  ["https://api.mexc.com/api/v3/ticker/price?symbol=PIUSDT", (d) => d?.price, "MEXC"],
  ["https://api.pionex.com/api/v1/market/tickers?symbol=PI_USDT", (d) => d?.data?.tickers?.[0]?.close, "Pionex"]
];

// Anything outside the range is a broken feed, not a price.
async function readPrice([url, pick, name], min, max) {
  const r = await fetch(url, { signal: AbortSignal.timeout(2500) });
  if (!r.ok) throw new Error("bad status");
  const price = Number(pick(await r.json()));
  if (!(price > min && price < max)) throw new Error("bad price");
  return { price, name };
}

async function readAll(sources, min, max) {
  const settled = await Promise.allSettled(sources.map((s) => readPrice(s, min, max)));
  return settled.filter((s) => s.status === "fulfilled").map((s) => s.value).sort((a, b) => a.price - b.price);
}

const middle = (found) => (found[Math.floor((found.length - 1) / 2)].price + found[Math.ceil((found.length - 1) / 2)].price) / 2;

async function middleOf(sources) {
  const found = await readAll(sources, 1000, 20000);
  return found.length ? middle(found) : null;
}

// US dollars for 1 Pi. Null when it can't be trusted, so that nothing is sold on a guess.
// PI_USD_RATE fixes the rate, for testing only.
async function getPiUsdRate() {
  const fixed = Number(process.env.PI_USD_RATE);
  if (fixed > 0) return { piUsd: fixed, sources: ["fixed"] };
  const found = await readAll(PI, 0.0001, 1000);
  if (found.length < 2) return { piUsd: null, sources: [] };
  const mid = middle(found);
  const close = found.filter((f) => Math.abs(f.price / mid - 1) <= 0.05);
  if (close.length < 2) return { piUsd: null, sources: [] };
  return { piUsd: middle(close), sources: close.map((f) => f.name) };
}

// Live gold price in US dollars per gram, with a fixed fallback if every feed is down.
async function getGoldUsdPerGram() {
  const ounce = (await middleOf(SPOT)) ?? (await middleOf(BACKUP));
  if (ounce === null) return { goldUsdPerGram: FALLBACK_GOLD_USD_PER_GRAM, liveFeed: false };
  return { goldUsdPerGram: Number((ounce / OUNCE_GRAMS).toFixed(2)), liveFeed: true };
}

module.exports = { getGoldUsdPerGram, getPiUsdRate };
