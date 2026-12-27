const crypto = require("node:crypto");
const { rateLimit } = require("./_guard");

// The built-in test seed is public, so it is never used on mainnet.
const SEED_HEX = process.env.ORACLE_ED25519_SEED_HEX ||
  (process.env.PI_NETWORK_PASSPHRASE === "Pi Network" ? "" : "07".repeat(32));
const PRICE_HISTORY = [];

function getOracleKeyPair() {
  if (!SEED_HEX) throw new Error("ORACLE_ED25519_SEED_HEX is not set");
  const seed = Buffer.from(SEED_HEX, "hex");
  const pkcs8Prefix = Buffer.from("302e020100300506032b657004220420", "hex");
  const privateKey = crypto.createPrivateKey({ key: Buffer.concat([pkcs8Prefix, seed]), format: "der", type: "pkcs8" });
  const spki = crypto.createPublicKey(privateKey).export({ format: "der", type: "spki" });
  return { privateKey, publicKeyHex: spki.subarray(spki.length - 32).toString("hex") };
}

async function fetchJson(u) {
  const r = await fetch(u, { signal: AbortSignal.timeout(2500) });
  if (!r.ok) throw new Error("bad_status");
  return r.json();
}

async function fetchPiMedian() {
  const feeds = [
    ["OKX", "https://www.okx.com/api/v5/market/ticker?instId=PI-USDT", (d) => parseFloat(d?.data?.[0]?.last)],
    ["Bitget", "https://api.bitget.com/api/v2/spot/market/tickers?symbol=PIUSDT", (d) => parseFloat(d?.data?.[0]?.lastPr)],
    ["Kraken", "https://api.kraken.com/0/public/Ticker?pair=PIUSD", (d) => parseFloat(Object.values(d?.result || {})[0]?.c?.[0])],
    ["Gate", "https://api.gateio.ws/api/v4/spot/tickers?currency_pair=PI_USDT", (d) => parseFloat(d?.[0]?.last)],
    ["MEXC", "https://api.mexc.com/api/v3/ticker/price?symbol=PIUSDT", (d) => parseFloat(d?.price)],
    ["Pionex", "https://api.pionex.com/api/v1/market/tickers?symbol=PI_USDT", (d) => parseFloat(d?.data?.tickers?.[0]?.close)]
  ];
  const settled = await Promise.allSettled(feeds.map(async ([name, u, pick]) => {
    const px = pick(await fetchJson(u));
    if (!Number.isFinite(px) || px <= 0) throw new Error("bad_px");
    return { name, px };
  }));
  const ok = settled.filter((s) => s.status === "fulfilled").map((s) => s.value).sort((a, b) => a.px - b.px);
  if (ok.length === 0) return { piUsd: 0.85, sources: [] };
  const mid = Math.floor(ok.length / 2);
  const piUsd = ok.length % 2 === 1 ? ok[mid].px : (ok[mid - 1].px + ok[mid].px) / 2;
  return { piUsd, sources: ok.map((x) => x.name) };
}

async function fetchLiveRates() {
  let goldUsdPerGram = 117.05;
  const [goldRes, piAgg] = await Promise.allSettled([
    fetchJson("https://data-asg.goldprice.org/dbXRates/USD"),
    fetchPiMedian()
  ]);
  if (goldRes.status === "fulfilled") {
    const oz = goldRes.value?.items?.[0]?.xauPrice;
    if (oz > 0) goldUsdPerGram = oz / 31.1034768;
  }
  const { piUsd, sources } = piAgg.status === "fulfilled" ? piAgg.value : { piUsd: 0.85, sources: [] };
  const piPerCmx = (goldUsdPerGram * 0.01) / piUsd;
  return { goldUsdPerGram, piUsd, piPerCmx, sources };
}

module.exports = async function handler(req, res) {
  if (!rateLimit(req, res, { key: "oracle", max: 60, windowMs: 60000 })) return;
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const { goldUsdPerGram, piUsd, piPerCmx, sources } = await fetchLiveRates();
    PRICE_HISTORY.push({ ts: nowSec, piPerCmx });
    while (PRICE_HISTORY.length > 0 && nowSec - PRICE_HISTORY[0].ts > 3600) PRICE_HISTORY.shift();
    const recent15m = PRICE_HISTORY.filter((p) => nowSec - p.ts <= 900);
    const twap15m = recent15m.reduce((a, p) => a + p.piPerCmx, 0) / recent15m.length;
    const min1h = Math.min(...PRICE_HISTORY.map((p) => p.piPerCmx));
    const max1h = Math.max(...PRICE_HISTORY.map((p) => p.piPerCmx));
    const drop1hBps = Math.max(0, Math.round(((piPerCmx - min1h) / min1h) * 10000));
    const vol1hBps = Math.max(50, Math.round(((max1h - min1h) / twap15m) * 10000));
    const spotScaled = BigInt(Math.round(piPerCmx * 1e7));
    const twapScaled = BigInt(Math.round(twap15m * 1e7));
    const msg = Buffer.alloc(40);
    msg.writeBigUInt64BE(spotScaled, 0);
    msg.writeBigUInt64BE(twapScaled, 8);
    msg.writeBigUInt64BE(BigInt(vol1hBps), 16);
    msg.writeBigUInt64BE(BigInt(drop1hBps), 24);
    msg.writeBigUInt64BE(BigInt(nowSec), 32);
    const { privateKey, publicKeyHex } = getOracleKeyPair();
    const sigHex = crypto.sign(null, msg, privateKey).toString("hex");
    res.status(200).json({
      market: { gold_usd_per_gram: Number(goldUsdPerGram.toFixed(2)), pi_usd: Number(piUsd.toFixed(4)), pi_per_cmx: Number(piPerCmx.toFixed(6)), pi_sources: sources, pi_source_count: sources.length },
      oracle_pubkey_hex: publicKeyHex,
      payload: { spot_pi_per_cmx: Number(spotScaled), twap_15m_pi_per_cmx: Number(twapScaled), volatility_1h_bps: vol1hBps, drop_1h_bps: drop1hBps, timestamp: nowSec },
      oracle_sig_hex: sigHex
    });
  } catch (err) {
    console.error("oracle", err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
};
