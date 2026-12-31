const BUCKETS = new Map();
const MAX_BUCKETS = 1000;

function getClientIp(req) {
  if (!req || !req.headers) return "internal";
  const fwd = req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || "";
  return String(fwd).split(",")[0].trim() || "unknown";
}

function pruneBuckets(now, windowMs) {
  for (const [id, timestamps] of BUCKETS) {
    const fresh = timestamps.filter((t) => now - t < windowMs);
    if (fresh.length) BUCKETS.set(id, fresh);
    else BUCKETS.delete(id);
  }
}

function rateLimit(req, res, { key = "api", max = 30, windowMs = 60000 } = {}) {
  const ip = getClientIp(req);
  if (ip === "internal") return true;
  const now = Date.now();
  if (BUCKETS.size > MAX_BUCKETS) pruneBuckets(now, windowMs);
  const id = `${key}:${ip}`;
  const arr = (BUCKETS.get(id) || []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    const message = "Too many requests. Please slow down.";
    if (res && res.setHeader) res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)));
    if (res && res.status) {
      res.status(429).json({
        code: "RATE_LIMITED",
        message,
        retryable: true,
        error: message
      });
    }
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
