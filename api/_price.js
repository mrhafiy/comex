const FALLBACK_GOLD_USD_PER_GRAM = 117.05;

// Live gold price in US dollars per gram, with a fixed fallback if the feed is down.
async function getGoldUsdPerGram() {
  try {
    const r = await fetch("https://data-asg." + "goldprice" + ".org/dbXRates/USD", { signal: AbortSignal.timeout(2500) });
    if (r.ok) {
      const ozPrice = (await r.json())?.items?.[0]?.xauPrice;
      if (ozPrice) return { goldUsdPerGram: Number((ozPrice / 31.1034768).toFixed(2)), liveFeed: true };
    }
  } catch (e) {}
  return { goldUsdPerGram: FALLBACK_GOLD_USD_PER_GRAM, liveFeed: false };
}

module.exports = { getGoldUsdPerGram };
