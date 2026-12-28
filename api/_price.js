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

async function readOunce([url, pick]) {
  const r = await fetch(url, { signal: AbortSignal.timeout(2500) });
  if (!r.ok) throw new Error("bad status");
  const price = Number(pick(await r.json()));
  // Anything outside this range is a broken feed, not a gold price.
  if (!(price > 1000 && price < 20000)) throw new Error("bad price");
  return price;
}

async function middleOf(sources) {
  const found = (await Promise.allSettled(sources.map(readOunce)))
    .filter((s) => s.status === "fulfilled").map((s) => s.value).sort((a, b) => a - b);
  if (!found.length) return null;
  return (found[Math.floor((found.length - 1) / 2)] + found[Math.ceil((found.length - 1) / 2)]) / 2;
}

// Live gold price in US dollars per gram, with a fixed fallback if every feed is down.
async function getGoldUsdPerGram() {
  const ounce = (await middleOf(SPOT)) ?? (await middleOf(BACKUP));
  if (ounce === null) return { goldUsdPerGram: FALLBACK_GOLD_USD_PER_GRAM, liveFeed: false };
  return { goldUsdPerGram: Number((ounce / OUNCE_GRAMS).toFixed(2)), liveFeed: true };
}

module.exports = { getGoldUsdPerGram };
