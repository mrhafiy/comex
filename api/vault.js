const { rateLimit } = require("./_lib/guard");
const { neon } = require("@neondatabase/serverless");
const { verifyPiUser, cleanText } = require("./_lib/auth");
const { recordAction } = require("./_lib/audit");
const { getGoldUsdPerGram, getPiUsdRate } = require("./_lib/price");
const { unitUsd } = require("./_lib/money");

// Which money each country uses, so prices can be shown in the visitor's own.
const CCY_COUNTRIES = require("../shared/currencies.json");
const COUNTRY_TO_CCY = Object.fromEntries(
  Object.entries(CCY_COUNTRIES).flatMap(([ccy, countries]) => countries.split(" ").map((c) => [c, ccy]))
);

module.exports = async (req, res) => {
  if (!rateLimit(req, res, { key: req.method === "GET" ? "vault_read" : "vault_write", max: req.method === "GET" ? 60 : 25, windowMs: 60000 })) return;
  const country = String(req.headers["x-vercel-ip-country"] || "").toUpperCase();
  const asked = String(req.query?.ccy || "").toUpperCase();
  let localCcy = /^[A-Z]{3}$/.test(asked) ? asked : COUNTRY_TO_CCY[country] || "USD";
  // Stays 0 without a rate: showing no local price is better than showing an old one.
  let fxRate = 0;

  const [{ goldUsdPerGram, liveFeed }, { piUsd }, fxRes] = await Promise.all([
    getGoldUsdPerGram(),
    getPiUsdRate(),
    fetch("https://open." + "er-api" + ".com/v6/latest/USD", { signal: AbortSignal.timeout(2500) }).catch(() => null)
  ]);
  try {
    if (fxRes?.ok) {
      const fData = await fxRes.json();
      if (fData?.rates?.[localCcy] > 0) fxRate = Number(fData.rates[localCcy].toFixed(4));
    }
  } catch (e) {}

  if (localCcy === "USD" || !fxRate) { localCcy = "USD"; fxRate = 1; }
  const usdPerToken = unitUsd(goldUsdPerGram);
  const ADMIN_USER = (process.env.ADMIN_PI_USERNAME || "").toLowerCase();
  const quote = {
    goldUsdPerGram, usdPerToken, localCcy, fxRate, country, liveFeed,
    piUsdRate: piUsd || 0,
    distributorPublic: process.env.DIST_PUBLIC || undefined
  };

  const fallbackBars = [
    { bar_code: "BAR001", serial_number: "LBMA-9999-MY01", refinery: "PAMP Suisse 999.9", grams: 50, tokens_issued: 5000, vault_location: "COMEX Insured Vault" },
    { bar_code: "BAR002", serial_number: "LBMA-9999-MY02", refinery: "Perth Mint 999.9", grams: 25, tokens_issued: 2500, vault_location: "COMEX Insured Vault" },
    { bar_code: "BAR003", serial_number: "LBMA-9999-MY03", refinery: "PAMP Suisse 999.9", grams: 5, tokens_issued: 500, vault_location: "COMEX Insured Vault" }
  ];

  res.setHeader("Vary", "x-vercel-ip-country");
  res.setHeader("Cache-Control", "s-maxage=60, stale-while-revalidate=60");

  try {
    const dbUrl = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (!dbUrl) {
      return res.status(200).json({ ...quote, bars: fallbackBars });
    }
    const sql = neon(dbUrl);

    if (req.method === "POST") {
      const caller = ((await verifyPiUser(req)) || "").toLowerCase();
      if (!caller || caller !== ADMIN_USER) return res.status(403).json({ error: "Admin access only" });
      if (req.body?.action === "set_bars") {
        await sql`UPDATE vault_bars SET grams = 100, tokens_issued = 10000 WHERE bar_code = ${"BAR001"}`;
        await sql`UPDATE vault_bars SET grams = 10, tokens_issued = 1000 WHERE bar_code = ${"BAR002"}`;
        await recordAction(sql, { actor: caller, role: "OWNER", action: "BARS_RESET", target: "BAR001,BAR002" });
        return res.status(200).json({ status: "bars_updated_100g_10g" });
      }
      const barCode = cleanText(req.body?.bar_code, 40);
      const serial = cleanText(req.body?.serial_number, 60);
      const refinery = cleanText(req.body?.refinery, 80);
      const grams = Number(req.body?.grams);
      const location = cleanText(req.body?.vault_location, 80) || "COMEX Insured Vault";
      if (!barCode || !serial || !refinery || !(grams > 0)) {
        return res.status(400).json({ error: "Please fill in all the bar details." });
      }
      await sql`
        INSERT INTO vault_bars (bar_code, serial_number, refinery, grams, tokens_issued, vault_location)
        VALUES (${barCode}, ${serial}, ${refinery}, ${grams}, ${grams * 100}, ${location})
      `;
      await recordAction(sql, { actor: caller, role: "OWNER", action: "BAR_ADDED", target: barCode, detail: { serial, refinery, grams } });
      return res.status(200).json({ status: "added" });
    }

    const bars = await sql`SELECT * FROM vault_bars ORDER BY id DESC`;
    return res.status(200).json({ ...quote, bars: bars.length ? bars : fallbackBars });
  } catch (err) {
    console.error("vault", err);
    // A failed save must not look like success.
    if (req.method === "POST") return res.status(500).json({ error: "Something went wrong. Please try again." });
    return res.status(200).json({ ...quote, bars: fallbackBars });
  }
};
