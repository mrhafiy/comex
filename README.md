![COMEX Jewellers Crest](public/logo.png)

# COMEX Jewellers — 1:1 Fractional Gold & P2P Bullion Protocol

A production-grade Real-World Asset (RWA) gold savings, fine jewellery redemption, and Peer-to-Peer (P2P) bullion marketplace built for **Pi Network (Protocol 23)**.

## Live App Links
- **Pi Browser (Staging / Testnet):** https://comex1926.pinet.com
- **Live Preview (Web Endpoint):** https://comex-coral-sigma.vercel.app
- **Privacy Policy & Terms:** https://comex-coral-sigma.vercel.app/privacy.html | /terms.html
- **AI Builder Template (llms.txt):** https://comex-coral-sigma.vercel.app/llms.txt
- **Protocol & Fractional Burn Manual:** [WHITEPAPER.md](./WHITEPAPER.md)

## Token & Backing Architecture
- **Asset Peg:** `1.00 CMXGOLD = 0.01g` (10mg) of audited `999.9` fine gold bullion (`100 CMXGOLD = 1.00g`).
- **Bar-by-Bar Solvency:** Each physical bullion bar is registered with its refinery serial number and SHA-256 assay certificate hash. Circulating `CMXGOLD` supply is mathematically capped (`<= vaulted_grams * 100`).
- **Two-Way Liquidity:**
  1. **Direct Shop Desk:** Buy fractional `999` gold or sell back (`-3%` spread).
  2. **Monthly Gold Auto-Save (Pi Subscriptions):** Automated monthly accumulation via Pi Network Subscription Service IDs `#663` (`1.2 π/mo`), `#664` (`6.0 π/mo`), and `#665` (`12.0 π/mo`) with `1g` / `5g` / `10g` savings milestone tracking and 3 maturity exit paths (Redeem `1g` Wafer, Spot Sell-Back, or P2P Listing).
  3. **Physical Redemption & 916 Boutique:** Burn multiples of `100 CMXGOLD` (`1.00g`) for `999` bullion wafers or `916 (22K)` fine jewellery with transparent workmanship (*upah*) fees, `0.25%` `CMXGOLD` loyalty rebates, and live catalogue/photo management via **Shop Pickup** or **Insured Courier**.
  4. **P2P Marketplace:** Pioneers buy and sell `CMXGOLD` directly using Pi Transfer, Local Bank / E-Wallet, or Wise with Horizon escrow verification and a `1%` shop facilitation fee.

## Tech Stack
- **Frontend:** Svelte 5 (Runes) + TypeScript + Vite + Three.js (procedural 3D `999.9` bullion ingot & π coin).
- **Backend API:** Vercel Serverless Functions (`api/*.js`) + `@stellar/stellar-sdk`.
- **Database:** Neon Serverless Postgres (`schema.sql`).
- **Smart Contract:** Rust Soroban RWA Vault Contract (`contracts/src/lib.rs`).

## Environment Variables (Vercel Production Secrets)
Configure these in Vercel **Settings -> Environment Variables** (never commit `.env` to Git):
- `DATABASE_URL` — Neon Postgres connection string
- `PI_API_KEY` — Pi Developer Portal server API key
- `ADMIN_PI_USERNAME` — Owner Pi username (unlocks `OWNER` privileges)
- `ENCRYPTION_SECRET` — 32-byte hex key for AES-256-GCM encryption of customer shipping PII
- `ISSUER_PUBLIC` / `DIST_PUBLIC` / `DIST_SECRET` — Pi Testnet/Mainnet asset & escrow keys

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

## Smart Contract & Role Architecture
- **Soroban RWA Contract (`contracts/src/lib.rs`):** Includes 1:1 reserve solvency caps, on-chain P2P escrow (`99%` buyer / `1%` treasury fee), `sell_back` treasury returns, `redeem_burn` physical redemptions, SEP-41 allowances, and 2-step admin rotation.
- **3-Tier Boutique Governance (`api/staff.js`, `api/catalog.js`, `api/customers.js`):** Separates `OWNER` (full vault restock, minting, and role governance), `MANAGER` (catalogue pricing, Pioneer VIP CRM rewards, and staff oversight), `STAFF` (order fulfillment, courier dispatch, and `360×360` product photo uploads), and `USER` (buy, auto-save, sell, P2P, redeem).

## Security Controls
- **Server-Side Pi Token Auth (`api/_auth.js`):** Verifies `Authorization: Bearer <accessToken>` directly against Pi's `/v2/me` endpoint.
- **PDPA-Grade PII Encryption:** Customer names, phone numbers, and delivery addresses are encrypted at rest via `AES-256-GCM`.
- **SQL & XSS Hardening:** Parameterized Neon SQL templates and strict input sanitization.


## Pioneer Membership, P2P Escrow & 4-Role Pi Payroll (`v2.2`)
- **Pioneer Digital Membership Card & Genesis 3.14K Wafer Pass (`api/customers.js`, `api/perks.js`):** Digital Pioneer Membership Card with VIP tier progress (`MEMBER` -> `SILVER` -> `GOLD` -> `SOVEREIGN`), encrypted KYC & insured delivery profile, live order tracking & refinery assay serial receipts, plus the commemorative 3,140-edition **Genesis 3.14K Wafer Pass** (`3.14 π` Testnet / `3,140 π` Mainnet).
- **Order Dispatch & P2P Escrow Desk (`api/orders.js`, `api/p2p.js`):** Executive KPI strip (`Gold Sold`, `Pending`, `Pioneers`, `3.14K Mints`), courier tracking & assay serial assignment drawer, and Owner/Manager P2P escrow resolution.
- **4-Role Governance, ESOP & Pi Wallet Payroll (`api/staff.js`, `api/catalog.js`):**
  - **`OWNER`:** Full vault bar restock, role appointments, ESOP grants, and treasury payouts.
  - **`MANAGER`:** Catalogue pricing/creation, Pioneer VIP CRM rewards, P2P escrow resolution, staff scheduling, and configurable Net Margin (`%`) profit-share.
  - **`ACCOUNTANT`** *(standalone or dual-hatted on a Manager)*: Finance audit, `1.00 CMX` Employee Bullion Grants (ESOP), and 1-click Pi App-to-User (`A2U`) salary & profit-share payouts directly to team Pi Wallets.
  - **`STAFF`:** Order dispatch, refinery bar serial & courier tracking assignment, product photo uploads, and customer CRM notes.

---

<p align="center">
  <a href="https://github.com/mrhafiy">
    <img src="public/bofh-footer.svg" alt="BOFH - bə-NEV-uh-lənt ∨ bæs.tərd" width="260" />
  </a>
</p>
