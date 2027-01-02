![COMEX Jewellers Crest](public/logo.png)

# COMEX Jewellers — 1:1 Fractional Gold & P2P Bullion Protocol

A production-grade Real-World Asset (RWA) gold savings, fine jewellery redemption, and Peer-to-Peer (P2P) bullion marketplace built for **Pi Network (Protocol 23)**.

## Live App Links
- **Pi Browser (Staging / Testnet):** https://comex1926.pinet.com
- **Live Preview (Web Endpoint):** https://comex-coral-sigma.vercel.app
- **Privacy Policy & Terms:** https://comex-coral-sigma.vercel.app/privacy.html | /terms.html
- **AI Builder Template (llms.txt):** https://comex-coral-sigma.vercel.app/llms.txt
- **Protocol & Fractional Burn Manual:** [WHITEPAPER.md](./docs/WHITEPAPER.md)

## Token & Backing Architecture
- **Asset Peg:** `1.00 CMXGOLD = 0.01g` (10mg) of audited `999.9` fine gold bullion (`100 CMXGOLD = 1.00g`).
- **Bar-by-Bar Solvency:** Each physical bullion bar is registered with its refinery serial number and SHA-256 assay certificate hash. Circulating `CMXGOLD` supply is mathematically capped (`<= vaulted_grams * 100`).
- **Two-Way Liquidity & Ecosystem Modules:**
  1. **Direct Shop Desk (`api/oracle.js`, `api/payment.js`):** Buy fractional `999` gold or sell back (`-3%` spread) guarded by a 15-minute TWAP and volatility circuit breaker.
  2. **Monthly Gold Auto-Save (Pi Subscriptions):** Automated monthly accumulation via Pi Network Subscription Service IDs `#663` (`1.2 π/mo`), `#664` (`6.0 π/mo`), and `#665` (`12.0 π/mo`) with `1g` / `5g` / `10g` savings milestone tracking and 3 maturity exit paths (Redeem `1g` Wafer, Spot Sell-Back, or P2P Listing).
  3. **Physical Redemption & 916 Boutique (`api/catalog.js`, `api/orders.js`):** Burn multiples of `100 CMXGOLD` (`1.00g`) for `999` bullion wafers or `916 (22K)` fine jewellery with transparent workmanship (*upah*) fees, `0.25%` `CMXGOLD` loyalty rebates, refinery bar serial assignment, and courier tracking via **Shop Pickup** or **Insured Courier**.
  4. **P2P Marketplace & Escrow Desk (`api/p2p.js`):** Pioneers buy and sell `CMXGOLD` directly using Pi Transfer, Local Bank / E-Wallet, or Wise with Horizon escrow verification, `pi.toml` DEX discovery, a `1%` shop facilitation fee, and Owner/Manager escrow resolution.
  5. **Pioneer Profile & Genesis 3.14K Wafer Pass (`api/customers.js`, `api/perks.js`):** Pioneer Card with VIP tier progress (`MEMBER` -> `SILVER` -> `GOLD` -> `SOVEREIGN`), encrypted KYC & delivery settings, auto-detected Pi Wallet (`wallet_address` scope), order receipts, and the 3,140-edition **Genesis 3.14K Wafer Pass** (`3.14 π` Testnet / `3,140 π` Mainnet).
  6. **Multi-Vendor Stores, Seller Plans & Handover PIN Escrow (`api/vendors.js`, `db/migrations/008_multivendor_guild_escrow.sql`):**
     - **Verified Goldsmith & Bullion Guild:** Third-party `916` jewellery stores and `999.9` bullion dealers onboard with encrypted global Business Registration / Tax ID, on-chain Pi wallet ownership verification, refundable `CMXGOLD` security bonds, multi-branch counter QR tokens, and role-based staff access (`VENDOR_OWNER`, `BRANCH_MANAGER`, `COUNTER_STAFF`).
     - **Store-Tagged Auto-Save & Direct Checkout:** Pioneers select a target store in **Buy**, **Monthly Gold Auto-Save** (`#663`–`#665`), or **Shop** to accumulate savings or purchase store-listed items directly.
     - **Seller Subscription Tiers (`#663`–`#665`):** Merchants subscribe to **Starter** (`1.2 π/mo` • `4.5%` fee), **Pro** (`6.0 π/mo` • `3.0%` fee), or **Guild NFT** (`12.0 π/mo` • `1.5%` fee + Vault NFT minting approval).
     - **6-State Stock & 6-Digit Handover PIN Escrow:** Enforces `WAITING_ISSUER` -> `IN_STOCK` -> `SOLD_PENDING_HANDOVER` -> `OUT_OF_STOCK` lifecycle, locking escrow funds until the buyer inspects the gold and shares their unique **6-Digit Handover PIN** (with 24-hour uncut unboxing video arbitration for courier disputes).

## Tech Stack
- **Frontend:** Svelte 5 (Runes) + TypeScript + Vite + Three.js (procedural 3D `999.9` bullion ingot & π coin).
- **Backend API:** Vercel Serverless Functions (`api/*.js`) + `@stellar/stellar-sdk`.
- **Database:** Neon Serverless Postgres (`db/migrations/*.sql`, run in number order).
- **Smart Contract:** Rust Soroban RWA Vault Contract (`contracts/src/lib.rs`).

## Environment Variables (Vercel Production Secrets)
Configure these in Vercel **Settings -> Environment Variables** (never commit `.env` to Git):
- `DATABASE_URL` — Neon Postgres connection string
- `PI_API_KEY` — Pi Developer Portal server API key
- `ADMIN_PI_USERNAME` — Owner Pi username (unlocks `OWNER` privileges)
- `APP_NETWORK` — `testnet` (Staging) or `mainnet` (Production)
- `ENCRYPTION_SECRET` — 32-byte hex key for AES-256-GCM encryption of customer shipping PII
- `ISSUER_PUBLIC` / `DIST_PUBLIC` / `DIST_SECRET` — Pi Testnet/Mainnet asset & escrow keys
- `GENESIS_314K_CONTRACT_ID` — Soroban contract ID for the Genesis 3.14K Wafer Pass

## Local Development & Smart Contract Commands
```bash
# Run frontend dev server
npm run dev

# Build production web bundle
npm run build

# Compile Rust Soroban RWA contract to WebAssembly
cargo build --manifest-path contracts/Cargo.toml --target wasm32-unknown-unknown --release

# Run Rust RWA security & solvency test suite
cargo test --manifest-path contracts/Cargo.toml
```

## Smart Contract, Governance & Pi Payroll Architecture
- **Soroban RWA Contract (`contracts/src/lib.rs`):** Enforces 1:1 reserve solvency caps, on-chain P2P escrow (`99%` buyer / `1%` treasury fee), `sell_back` treasury returns, `redeem_burn` physical redemptions, SEP-41 allowances, and 2-step admin rotation.
- **4-Role Boutique Governance, ESOP & Pi Payroll (`api/staff.js`, `api/catalog.js`, `api/customers.js`, `api/p2p.js`):**
  - **`OWNER`:** Full vault bar restock, role appointments, `CMXGOLD` ESOP grants, and treasury payouts.
  - **`MANAGER`:** Catalogue pricing/creation, Pioneer VIP CRM rewards, P2P escrow resolution, staff scheduling, and configurable Net Margin (`%`) profit-share.
  - **`ACCOUNTANT`** *(standalone or dual-hatted on a Manager)*: Finance audit, `1.00 CMX` Employee Bullion Grants (ESOP), and 1-click Pi App-to-User (`A2U`) salary & profit-share payouts directly to team Pi Wallets.
  - **`STAFF`:** Order dispatch, refinery bar serial & courier tracking assignment, product photo uploads, and customer CRM notes.
  - **`USER`:** Buy, auto-save, sell, P2P trade, redeem, and manage Pioneer profile & settings.

## Security & Risk Controls
- **Server-Side Pi Token Auth (`api/_lib/auth.js`):** Verifies `Authorization: Bearer <accessToken>` directly against Pi's `/v2/me` endpoint and links Pioneer `uid` for on-chain A2U payroll.
- **PDPA-Grade PII Encryption:** Customer names, phone numbers, and delivery addresses are encrypted at rest via `AES-256-GCM`.
- **SQL, XSS & Anti-Fraud Hardening:** Parameterized Neon SQL templates, strict input sanitization, SHA-256 salted **6-Digit Handover PIN** escrow release, and dedicated Marketplace & Anti-Fraud disclosures (`/terms.html`, `/risk.html`).

---

<p align="center">
  <a href="https://github.com/mrhafiy">
    <img src="public/bofh-footer.svg" alt="BOFH - bə-NEV-uh-lənt ∨ bæs.tərd" width="260" />
  </a>
</p>
