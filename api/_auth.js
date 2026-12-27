const crypto = require("crypto");
const tokenCache = new Map();

const cleanText = (val, max = 180) => {
  if (val === null || val === undefined) return "";
  return String(val).replace(/[<>]/g, "").trim().slice(0, max);
};

const getCipherKey = () => {
  // No built-in default: a key that is in the source code protects nothing.
  const raw = process.env.ENCRYPTION_SECRET || process.env.PI_API_KEY;
  if (!raw) throw new Error("ENCRYPTION_SECRET is not set");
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
// Transfers are public, so a sender's address proves nothing on its own. Each user gets a number
// to add as the note on their transfer, which ties that deposit to their account.
const depositNote = (username) => {
  const digest = crypto.createHmac("sha256", getCipherKey()).update("deposit:" + String(username).toLowerCase()).digest();
  return String(1000000000 + digest.readUInt32BE(0)); // never starts with 0
};

// Checks that this user's own transfer moved exactly this much gold into the vault. Fails closed.
const verifyHorizonDeposit = async (txHash, expectedAmount, sellerWallet, username) => {
  const hash = cleanText(txHash, 80).toLowerCase();
  const fail = (error) => ({ valid: false, error });
  if (!/^[a-f0-9]{64}$/.test(hash)) {
    return fail("Send your gold to the COMEX vault first, then add the transfer reference.");
  }
  const escrowPublic = process.env.DIST_PUBLIC;
  const issuerPublic = process.env.ISSUER_PUBLIC;
  if (!escrowPublic || !issuerPublic) return fail("This service is paused. Please try again later.");

  try {
    const base = `https://api.testnet.${"minepi"}.com/transactions/${hash}`;
    const get = (url) => fetch(url, { signal: AbortSignal.timeout(4000) });
    const [txRes, opsRes] = await Promise.all([get(base), get(base + "/operations")]);
    if (!txRes.ok || !opsRes.ok) return fail("We couldn't find that transfer. Please check the reference.");
    const tx = await txRes.json();
    if (tx.successful === false || String(tx.memo || "").trim() !== depositNote(username)) {
      return fail("That transfer doesn't carry your transfer note.");
    }
    const opsData = await opsRes.json();
    const match = (opsData?._embedded?.records || []).find(
      (op) =>
        op.type === "payment" &&
        op.from === sellerWallet &&
        op.to === escrowPublic &&
        op.asset_code === "CMXGOLD" &&
        op.asset_issuer === issuerPublic &&
        Math.abs(Number(op.amount) - Number(expectedAmount)) < 0.0000001
    );
    if (!match) return fail("That transfer doesn't match your wallet and gold amount.");
    return { valid: true, hash };
  } catch (e) {
    return fail("We couldn't check that transfer. Please try again.");
  }
};

const verifyPiUser = async (req) => { const s = await verifyPiSession(req); return s ? s.username : null; };

module.exports = { verifyPiUser, verifyPiSession, cleanText, encryptPII, decryptPII, depositNote, verifyHorizonDeposit };
