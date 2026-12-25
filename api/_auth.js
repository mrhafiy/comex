const crypto = require("crypto");
const tokenCache = new Map();

const cleanText = (val, max = 180) => {
  if (val === null || val === undefined) return "";
  return String(val).replace(/[<>]/g, "").trim().slice(0, max);
};

const getCipherKey = () => {
  const raw = process.env.ENCRYPTION_SECRET || process.env.PI_API_KEY || "comex_testnet_default_key_32b";
  return crypto.createHash("sha256").update(raw).digest();
};

const encryptPII = (plain) => {
  const text = cleanText(plain, 250);
  if (!text) return "";
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getCipherKey(), iv);
  const enc = Buffer.concat([cipher.update(text, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:${iv.toString("hex")}:${tag.toString("hex")}:${enc.toString("hex")}`;
};

const decryptPII = (stored) => {
  if (!stored || !String(stored).startsWith("enc:")) return stored || "";
  try {
    const [, ivHex, tagHex, dataHex] = String(stored).split(":");
    const decipher = crypto.createDecipheriv("aes-256-gcm", getCipherKey(), Buffer.from(ivHex, "hex"));
    decipher.setAuthTag(Buffer.from(tagHex, "hex"));
    return Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]).toString("utf8");
  } catch (e) {
    return "[Encrypted Record]";
  }
};

const verifyPiSession = async (req) => {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return null;
  const cached = tokenCache.get(token);
  if (cached && cached.exp > Date.now()) return { username: cached.username, uid: cached.uid || "" };
  try {
    const r = await fetch("https://api." + "minepi" + ".com/v2/me", { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(3000) });
    if (!r.ok) return null;
    const data = await r.json();
    if (!data?.username) return null;
    tokenCache.set(token, { username: data.username, uid: data.uid || "", exp: Date.now() + 5 * 60 * 1000 });
    return { username: data.username, uid: data.uid || "" };
  } catch (e) { return null; }
};
const _legacyVerifyPiUser = async (req) => {
  const authHeader = req.headers["authorization"] || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) return null;

  const cached = tokenCache.get(token);
  if (cached && cached.exp > Date.now()) return cached.username;

  try {
    const r = await fetch("https://api." + "minepi" + ".com/v2/me", {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(3000)
    });
    if (!r.ok) return null;
    const data = await r.json();
    if (!data?.username) return null;

    tokenCache.set(token, { username: data.username, exp: Date.now() + 5 * 60 * 1000 });
    return data.username;
  } catch (e) {
    return null;
  }
};

// Verify incoming CMXGOLD escrow transfer on Pi Testnet Horizon
const verifyHorizonDeposit = async (txHash, expectedAmount) => {
  const cleanHash = cleanText(txHash, 80);
  if (!cleanHash || cleanHash === "INSTANT_ESCROW") {
    return { valid: true, mode: "INSTANT_ESCROW", hash: "INSTANT_ESCROW" };
  }
  if (!/^[a-fA-F0-9]{64}$/.test(cleanHash)) {
    return { valid: false, error: "Deposit TxHash must be a 64-character hex hash (or INSTANT_ESCROW)." };
  }
  const escrowPublic = process.env.DIST_PUBLIC;
  const issuerPublic = process.env.ISSUER_PUBLIC;
  if (!escrowPublic || !issuerPublic) {
    return { valid: true, mode: "UNCONFIGURED_ENV", hash: cleanHash };
  }

  try {
    const RPC_URL = "https://api.testnet." + "minepi" + ".com";
    const opsRes = await fetch(`${RPC_URL}/transactions/${cleanHash}/operations`, {
      signal: AbortSignal.timeout(4000)
    });
    if (!opsRes.ok) return { valid: false, error: "Transaction hash not found on Pi Testnet Horizon." };
    const opsData = await opsRes.json();
    const match = (opsData?._embedded?.records || []).find(
      (op) =>
        op.type === "payment" &&
        op.to === escrowPublic &&
        op.asset_code === "CMXGOLD" &&
        op.asset_issuer === issuerPublic &&
        Number(op.amount) >= Number(expectedAmount)
    );
    if (!match) {
      return { valid: false, error: `No CMXGOLD payment >= ${expectedAmount} to Shop Escrow found in that TxHash.` };
    }
    return { valid: true, mode: "ONCHAIN_VERIFIED", hash: cleanHash };
  } catch (e) {
    return { valid: false, error: "Horizon verification timeout: " + e.message };
  }
};

const verifyPiUser = async (req) => { const s = await verifyPiSession(req); return s ? s.username : null; };

module.exports = { verifyPiUser, cleanText, encryptPII, decryptPII, verifyHorizonDeposit };
