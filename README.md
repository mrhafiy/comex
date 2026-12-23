# COMEX Jewellers (`comex1926.pinet.com`)

**Fractional 999.9 LBMA Bullion & 916 (22K) Fine Jewellery dApp on Pi Network**

COMEX Jewellers bridges physical gold savings and Malaysian 916 craftsmanship with the Pi Network ecosystem. Pioneers can accumulate fractional 24K gold (`1 CMXGOLD = 0.01g`), automate monthly gold savings via Pi Subscriptions, redeem physical 999.9 wafers or 916 jewellery, and trade peer-to-peer with on-chain Horizon verification.

---

## Core Features

* **Fractional 999.9 Gold (`CMXGOLD`):** Pegged 1:1 to physical vaulted bullion (`1 CMXGOLD = 0.01g` fine gold, `100 CMXGOLD = 1.00g`) with live XAU/USD and MYR spot conversion.
* **Monthly Gold Auto-Save (Pi Subscriptions):**
  * **Starter Plan (`#663`):** `1.2 π/mo` recurring gold accumulation.
  * **Builder Plan (`#664`):** `6.0 π/mo` accelerated goal builder.
  * **Sovereign Plan (`#665`):** `12.0 π/mo` high-velocity bullion accumulation.
  * **Maturity Exit Options:** Redeem physical `1g` wafer, sell back at live spot, or list on the P2P orderbook upon reaching `1.00g` (`100 CMXGOLD`).
* **916 (22K) & 999.9 Boutique Storefront:** Curated rings, charms, bracelets, and LBMA-serialized wafers with transparent spot gold + *upah* (workmanship) pricing and `0.25%` `CMXGOLD` loyalty rebates.
* **P2P Gold Marketplace:** Peer-to-peer `CMXGOLD` orderbook supporting Pi and local fiat settlement with escrow status tracking.
* **Web3 Backoffice & 3-Tier Governance:**
  * **`OWNER`:** Serialized vault bar registration, token minting, role appointments, catalogue, CRM, and orders.
  * **`MANAGER`:** Catalogue & *upah* management, Pioneer VIP loyalty rewards, order fulfillment, and counter staff management.
  * **`STAFF`:** Order fulfillment, shipping updates, and product photography uploads.

---

## Tech Stack

* **Frontend:** Svelte 5 (Runes), TypeScript, Vite, Three.js (interactive 3D bullion hero)
* **Web3 & Blockchain:** Pi Network SDK (`authenticate`, `createPayment`, `createSubscription`), Pi Horizon API verification
* **Backend & Database:** Vercel Serverless Functions (`api/*.js`), Neon Serverless PostgreSQL (`@neondatabase/serverless`)

---

## Local Development & Deployment

```bash
npm install
npm run dev
npx tsc --noEmit && npm run build
npx vercel --prod --yes
```
