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
  2. **Physical Redemption:** Burn multiples of `100 CMXGOLD` (`1.00g`) for `999` bullion wafers or `916 (22K)` fine jewellery with transparent workmanship fees, via **Shop Pickup** or **Insured Courier**.
  3. **P2P Marketplace:** Pioneers buy and sell `CMXGOLD` directly using Pi Transfer, Local Bank / E-Wallet, or Wise with Horizon escrow verification and a `1%` shop facilitation fee.

## Tech Stack
- **Frontend:** SolidJS + Vite + Three.js (procedural 3D `999.9` bullion ingot & π coin).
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
- **Role-Based Access Control (`api/staff.js`):** Separates `OWNER` (full vault + staff management), `STAFF` (order fulfillment & courier dispatch), and `USER` (buy, sell, P2P, redeem).

## Security Controls
- **Server-Side Pi Token Auth (`api/_auth.js`):** Verifies `Authorization: Bearer <accessToken>` directly against Pi's `/v2/me` endpoint.
- **PDPA-Grade PII Encryption:** Customer names, phone numbers, and delivery addresses are encrypted at rest via `AES-256-GCM`.
- **SQL & XSS Hardening:** Parameterized Neon SQL templates and strict input sanitization.
