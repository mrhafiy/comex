const BUCKETS = new Map();

function getClientIp(req) {
  if (!req || !req.headers) return "internal";
  const fwd = req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || "";
  return String(fwd).split(",")[0].trim() || "unknown";
}

function rateLimit(req, res, { key = "api", max = 30, windowMs = 60000 } = {}) {
  const ip = getClientIp(req);
  if (ip === "internal") return true;
  const now = Date.now();
  const id = `${key}:${ip}`;
  const arr = (BUCKETS.get(id) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    if (res && res.setHeader) res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)));
    if (res && res.status) res.status(429).json({ error: "Too many requests. Please slow down." });
    return false;
  }
  arr.push(now);
  BUCKETS.set(id, arr);
  return true;
}

function posNum(v, { min = 0.000001, max = 1e9 } = {}) {
  const n = Number(v);
  return Number.isFinite(n) && n >= min && n <= max ? n : null;
}

function safeId(v, maxLen = 80) {
  if (typeof v !== "string") return "";
  return v.trim().replace(/[^a-zA-Z0-9_.:-]/g, "").slice(0, maxLen);
}

module.exports = { rateLimit, posNum, safeId };
