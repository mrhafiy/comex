const crypto = require("node:crypto");

const SEED_HEX = process.env.ORACLE_ED25519_SEED_HEX || "07".repeat(32);
const PRICE_HISTORY = [];

function getOracleKeyPair() {
  const seed = Buffer.from(SEED_HEX, "hex");
  const pkcs8Prefix = Buffer.from("302e020100300506032b657004220420", "hex");
  const privateKey = crypto.createPrivateKey({
    key: Buffer.concat([pkcs8Prefix, seed]),
    format: "der",
    type: "pkcs8",
  });
  const spki = crypto.createPublicKey(privateKey).export({ format: "der", type: "spki" });
  const publicKeyHex = spki.subarray(spki.length - 32).toString("hex");
  return { privateKey, publicKeyHex };
}

async function fetchLiveRates() {
  let goldUsdPerGram = 117.05;
  let piUsd = 0.85;

  try {
    const [goldRes, piRes] = await Promise.all([
      fetch("https://data-asg." + "goldprice" + ".org/dbXRates/USD", { signal: AbortSignal.timeout(2500) }),
      fetch("https://www." + "okx" + ".com/api/v5/market/ticker?instId=PI-USDT", { signal: AbortSignal.timeout(2500) }),
    ]);

    if (goldRes.ok) {
      const gData = await goldRes.json();
      const ozPrice = gData?.items?.[0]?.xauPrice;
      if (ozPrice) goldUsdPerGram = ozPrice / 31.1034768;
    }
    if (piRes.ok) {
      const pData = await piRes.json();
      const lastPi = parseFloat(pData?.data?.[0]?.last);
      if (lastPi > 0) piUsd = lastPi;
    }
  } catch (e) {}

  const usdPerCmx = goldUsdPerGram * 0.01;
  const piPerCmx = usdPerCmx / piUsd;
  return { goldUsdPerGram, piUsd, piPerCmx };
}

module.exports = async function handler(req, res) {
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    const { goldUsdPerGram, piUsd, piPerCmx } = await fetchLiveRates();

    PRICE_HISTORY.push({ ts: nowSec, piPerCmx });
    while (PRICE_HISTORY.length > 0 && nowSec - PRICE_HISTORY[0].ts > 3600) {
      PRICE_HISTORY.shift();
    }

    const recent15m = PRICE_HISTORY.filter((p) => nowSec - p.ts <= 900);
    const twap15m = recent15m.reduce((acc, p) => acc + p.piPerCmx, 0) / recent15m.length;

    const min1h = Math.min(...PRICE_HISTORY.map((p) => p.piPerCmx));
    const max1h = Math.max(...PRICE_HISTORY.map((p) => p.piPerCmx));
    const drop1hBps = Math.max(0, Math.round(((piPerCmx - min1h) / min1h) * 10000));
    const vol1hBps = Math.max(50, Math.round(((max1h - min1h) / twap15m) * 10000));

    const spotScaled = BigInt(Math.round(piPerCmx * 1e7));
    const twapScaled = BigInt(Math.round(twap15m * 1e7));

    // Exact 40-byte big-endian message digest verified in contracts/src/lib.rs
    const msg = Buffer.alloc(40);
    msg.writeBigUInt64BE(spotScaled, 0);
    msg.writeBigUInt64BE(twapScaled, 8);
    msg.writeBigUInt64BE(BigInt(vol1hBps), 16);
    msg.writeBigUInt64BE(BigInt(drop1hBps), 24);
    msg.writeBigUInt64BE(BigInt(nowSec), 32);

    const { privateKey, publicKeyHex } = getOracleKeyPair();
    const sigHex = crypto.sign(null, msg, privateKey).toString("hex");

    res.status(200).json({
      market: {
        gold_usd_per_gram: Number(goldUsdPerGram.toFixed(2)),
        pi_usd: Number(piUsd.toFixed(4)),
        pi_per_cmx: Number(piPerCmx.toFixed(6)),
      },
      oracle_pubkey_hex: publicKeyHex,
      payload: {
        spot_pi_per_cmx: Number(spotScaled),
        twap_15m_pi_per_cmx: Number(twapScaled),
        volatility_1h_bps: vol1hBps,
        drop_1h_bps: drop1hBps,
        timestamp: nowSec,
      },
      oracle_sig_hex: sigHex,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
