// Shared constants, validators, and key codecs for Pi Subscriptions.
// Reused by api/_lib/subs.js and scripts/check-subscriptions.js so defaults never drift.

const DEFAULT_CONTRACT_ID = "CCUF75B6W3HRJTJD6O7OXNI72HGJ7DERZ5MUNOMFMSK23ME5GUIKPFYV";
const DEFAULT_RPC_URL = "https://rpc.testnet.minepi.com";
const DEFAULT_NET_PASS = "Pi Testnet";

const STROOPS_PER_PI = 1e7;
const GRACE_SEC = 3 * 86400; // store keeps discounted fee while renewal awaits collection
const RPC_TIMEOUT_MS = 5000;
const DEFAULT_CACHE_TTL_MS = 300000; // 5 minutes
const MAX_PAID_PERIODS = 200;
const INTENT_BEFORE_SEC = 3600;
const INTENT_AFTER_SEC = 120;
const STALE_INTENT_INTERVAL = "50 minutes";
const MAX_WALLETS_PER_USER = 4;
const COLLECT_CONCURRENCY = 4;

const WALLET_RE = /^G[A-Z2-7]{55}$/;
const isWallet = (w) => WALLET_RE.test(String(w || ""));
const stroopsToPi = (stroops) => Number(stroops) / STROOPS_PER_PI;

const getContractId = () => process.env.PI_SUB_CONTRACT_ID || DEFAULT_CONTRACT_ID;
const getContractTag = () => getContractId().slice(0, 8);

// Key codecs for used_payments. Keep prefixes aligned with existing production rows.
const encodeSubOwnerKey = (subId, tag = getContractTag()) =>
  `subown:${tag}:${Number(subId)}`;

const encodeSubPeriodKey = (subId, startedAt, periodNum, tag = getContractTag()) =>
  `sub:${tag}:${Number(subId)}:${Number(startedAt)}:${Number(periodNum)}`;

const encodeSubIntentKey = (wallet, serviceId, uid, vendorId = 0, tag = getContractTag()) =>
  `subint:${tag}:${wallet}:${Number(serviceId)}:${encodeURIComponent(String(uid || ""))}:${Number(vendorId) || 0}`;

function parseSubIntentKey(key) {
  const parts = String(key || "").split(":");
  if (parts.length < 6 || parts[0] !== "subint") return null;
  const [, tag, wallet, serviceId, rawUid, vendorId] = parts;
  return {
    tag,
    wallet,
    serviceId: Number(serviceId) || 0,
    uid: safeDecode(rawUid),
    vendorId: Number(vendorId) || 0
  };
}

const encodeSubAtPurpose = (serviceId, vendorId, uid, wallet) =>
  `SUB_AT:${Number(serviceId)}:${Number(vendorId) || 0}:${encodeURIComponent(String(uid || ""))}:${wallet}`;

function parseSubAtPurpose(purpose) {
  const parts = String(purpose || "").split(":");
  if (parts.length < 5 || parts[0] !== "SUB_AT") return null;
  const [, serviceId, vendorId, rawUid, wallet] = parts;
  return {
    serviceId: Number(serviceId) || 0,
    vendorId: Number(vendorId) || 0,
    uid: safeDecode(rawUid),
    wallet: wallet || ""
  };
}

function safeDecode(value) {
  try {
    return decodeURIComponent(String(value || ""));
  } catch {
    return String(value || "");
  }
}

module.exports = {
  DEFAULT_CONTRACT_ID,
  DEFAULT_RPC_URL,
  DEFAULT_NET_PASS,
  STROOPS_PER_PI,
  GRACE_SEC,
  RPC_TIMEOUT_MS,
  DEFAULT_CACHE_TTL_MS,
  MAX_PAID_PERIODS,
  INTENT_BEFORE_SEC,
  INTENT_AFTER_SEC,
  STALE_INTENT_INTERVAL,
  MAX_WALLETS_PER_USER,
  COLLECT_CONCURRENCY,
  WALLET_RE,
  isWallet,
  stroopsToPi,
  getContractId,
  getContractTag,
  encodeSubOwnerKey,
  encodeSubPeriodKey,
  encodeSubIntentKey,
  parseSubIntentKey,
  encodeSubAtPurpose,
  parseSubAtPurpose
};
