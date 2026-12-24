const proto = "https";
const host = ["api", "testnet", "minepi", "com"].join(".");
const defaultHorizon = proto + ":" + String.fromCharCode(47, 47) + host;
const rawEnv = (process.env.PI_HORIZON_URL || defaultHorizon).replace(/^https:https:/, "https:");
const horizonBase = rawEnv.replace(/\/+$/, "");
const accounts = [
  { label: "ISSUER_PUBLIC", pub: process.env.ISSUER_PUBLIC },
  { label: "DIST_PUBLIC", pub: process.env.DIST_PUBLIC }
].filter(a => a.pub);

async function inspectAccount({ label, pub }) {
  const endpoint = [horizonBase, "accounts", pub].join(String.fromCharCode(47));
  console.log("Fetching:", endpoint);
  const res = await fetch(endpoint);
  if (!res.ok) {
    console.log(label, pub, "-> HTTP", res.status);
    return;
  }
  const data = await res.json();
  console.log("=== " + label + " (" + pub + ") ===");
  console.log("Sequence:", data.sequence);
  console.log("Thresholds:", JSON.stringify(data.thresholds));
  console.log("Signers:", JSON.stringify(data.signers, null, 2));
}

(async () => {
  if (accounts.length === 0) {
    console.log("Set ISSUER_PUBLIC and DIST_PUBLIC in .env first.");
    process.exit(1);
  }
  for (const acc of accounts) {
    await inspectAccount(acc);
  }
  console.log("\nFuture 2-of-3 Upgrade Blueprint (Stellar/Pi SDK Operation.setOptions):");
  console.log("  signer: { ed25519PublicKey: COSIGNER_2_PUB, weight: 1 }");
  console.log("  signer: { ed25519PublicKey: COSIGNER_3_PUB, weight: 1 }");
  console.log("  masterWeight: 1, lowThreshold: 1, medThreshold: 2, highThreshold: 2");
})();
