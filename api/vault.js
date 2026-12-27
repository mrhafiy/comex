const { rateLimit } = require("./_guard");
const { neon } = require("@neondatabase/serverless");

const COUNTRY_TO_CCY = {
  MY: "MYR", SG: "SGD", ID: "IDR", PH: "PHP", TH: "THB", VN: "VND",
  IN: "INR", JP: "JPY", KR: "KRW", GB: "GBP", EU: "EUR", DE: "EUR",
  FR: "EUR", IT: "EUR", ES: "EUR", NL: "EUR", AU: "AUD", CA: "CAD",
  AE: "AED", SA: "SAR", NG: "NGN", BR: "BRL", US: "USD"
};

module.exports = async (req, res) => {
  if (!rateLimit(req, res, { key: req.method === "GET" ? "vault_read" : "vault_write", max: req.method === "GET" ? 60 : 25, windowMs: 60000 })) return;
  const country = (req.headers["x-vercel-ip-country"] || "MY").toUpperCase();
  const localCcy = COUNTRY_TO_CCY[country] || "USD";

  let goldUsdPerGram = 117.05;
  let fxRate = localCcy === "MYR" ? 4.45 : 1;
  let liveFeed = false;

  try {
    const [goldRes, fxRes] = await Promise.all([
      fetch("https://data-asg." + "goldprice" + ".org/dbXRates/USD", { signal: AbortSignal.timeout(2500) }),
      fetch("https://open." + "er-api" + ".com/v6/latest/USD", { signal: AbortSignal.timeout(2500) })
    ]);
    if (goldRes.ok) {
      const gData = await goldRes.json();
      const ozPrice = gData?.items?.[0]?.xauPrice;
      if (ozPrice) {
        goldUsdPerGram = Number((ozPrice / 31.1034768).toFixed(2));
        liveFeed = true;
      }
    }
    if (fxRes.ok) {
      const fData = await fxRes.json();
      if (fData?.rates?.[localCcy]) fxRate = Number(fData.rates[localCcy].toFixed(4));
    }
  } catch (e) {}

  const usdPerToken = Number((goldUsdPerGram * 0.01).toFixed(2));
  const ADMIN_USER = (process.env.ADMIN_PI_USERNAME).toLowerCase();

  const fallbackBars = [
    { bar_code: "BAR001", serial_number: "LBMA-9999-MY01", refinery: "PAMP Suisse 999.9", grams: 100, tokens_issued: 10000, vault_location: "Kuala Lumpur Depository" },
    { bar_code: "BAR002", serial_number: "LBMA-9999-MY02", refinery: "Perth Mint 999.9", grams: 10, tokens_issued: 1000, vault_location: "Kuala Lumpur Depository" }
  ];

  res.setHeader("Vary", "x-vercel-ip-country");
  res.setHeader("Cache-Control", "s-maxage=300, stale-while-revalidate");

  try {
    const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!dbUrl) {
      return res.status(200).json({ goldUsdPerGram, usdPerToken, localCcy, fxRate, country, liveFeed, bars: fallbackBars });
    }
    const sql = neon(dbUrl);

    if (req.method === "POST") {
      const caller = (req.headers["x-pi-user"] || "").toLowerCase();
      if (caller !== ADMIN_USER) return res.status(403).json({ error: "Admin access only" });
      if (req.body?.action === "set_bars") {
        await sql`UPDATE vault_bars SET grams = 100, tokens_issued = 10000 WHERE bar_code = ${"BAR001"}`;
        await sql`UPDATE vault_bars SET grams = 10, tokens_issued = 1000 WHERE bar_code = ${"BAR002"}`;
        return res.status(200).json({ status: "bars_updated_100g_10g" });
      }
      const { bar_code, serial_number, refinery, grams, vault_location } = req.body;
      const tokens_issued = Number(grams) * 100;
      await sql`
        INSERT INTO vault_bars (bar_code, serial_number, refinery, grams, tokens_issued, vault_location)
        VALUES (${bar_code}, ${serial_number}, ${refinery}, ${grams}, ${tokens_issued}, ${vault_location})
      `;
      return res.status(200).json({ status: "added" });
    }

    const bars = await sql`SELECT * FROM vault_bars ORDER BY id ASC`;
    return res.status(200).json({ goldUsdPerGram, usdPerToken, localCcy, fxRate, country, liveFeed, bars: bars.length ? bars : fallbackBars });
  } catch (err) {
    return res.status(200).json({ goldUsdPerGram, usdPerToken, localCcy, fxRate, country, liveFeed, bars: fallbackBars });
  }
};
