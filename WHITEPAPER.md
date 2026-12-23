# COMEX Jewellers — RWA Fractional Gold & Burn Protocol Manual

## 1. Fractional Backing & Unit Economics
- **Base Peg:** `1.00 CMXGOLD = 0.01 grams` (10 milligrams) of `999.9` (24K) investment-grade fine gold bullion.
- **Decimal Precision:** Native Stellar / Pi Protocol 23 assets support **7 decimal places** (`1 stroop = 0.0000001 CMXGOLD = 0.000000001g`), allowing micro-savings from `0.10 CMXGOLD` (`0.001g` / 1mg) upward.
- **Physical Conversion Ratio:**
  - `100.00 CMXGOLD` = `1.00g` physical gold
  - `100,000.00 CMXGOLD` = `1,000.00g` (1 kg) vaulted bullion bar

---

## 2. Fraction-Under-a-Fraction (Bar-by-Bar Solvency Architecture)
To eliminate single-key inflation risk, physical reserves follow a two-tier locking model:
1. **Immutable Bar Sub-Tokens (`BAR001`, `BAR002`, ...):**
   - Each physical bullion bar entering the depository is registered with its refinery name, serial number, weight in grams, and a **SHA-256 hash** of its assay certificate.
   - Its sub-token supply is minted once (`grams × 100`) and its issuer signing weight is permanently locked to **`0`**, making additional issuance for that bar mathematically impossible.
2. **Hard On-Chain Solvency Invariant (`contracts/src/lib.rs`):**
   - The Rust Soroban RWA Vault contract enforces:
     `Total Circulating CMXGOLD <= Total Audited Vaulted Grams × 100`
   - Any `mint()` call that would breach `100.00%` (`10,000 bps`) reserve backing automatically panics and reverts on-chain.
   - Independent auditors sign `attest_bar(bar_code)` on-chain to verify physical custody.

---

## 3. Token Lifecycle: Mint, Trade, Buyback & Burn

| Event | User Action | Physical Vault Effect | On-Chain Ledger Effect |
| :--- | :--- | :--- | :--- |
| **1. Vault Restock** | Owner logs new audited bar (`BAR003`, `500g`) | `500g` bar sealed in depository | Vault capacity increases by `+50,000 CMXGOLD` |
| **2. Fractional Purchase** | Pioneer buys `10 CMXGOLD` (`0.10g`) | Allocated from existing vaulted reserve | `10 CMXGOLD` transferred to Pioneer's `G...` wallet |
| **3. P2P Market Trade** | Seller lists `20 CMXGOLD` in P2P escrow | Gold remains untouched in vault | Buyer receives `99%` (`19.8 CMXGOLD`); `1%` (`0.2 CMXGOLD`) retained as shop facilitation fee |
| **4. Shop Buyback (`-3%`)** | Pioneer sells `15 CMXGOLD` back to shop | Gold remains in vault for future buyers | Pioneer returns `15 CMXGOLD` to Distributor; receives `Spot - 3%` payout |
| **5. Physical Redemption (`BURN`)** | Pioneer claims `100 CMXGOLD` (`1.00g` wafer or `916` jewellery) | `1.00g` physical gold handed over at shop counter or shipped via insured courier | **`redeem_burn()` permanently destroys `100 CMXGOLD`** and deducts `1.00g` from vaulted reserve |

---

## 4. Physical Redemption & Workmanship (*Upah*) Rules
- **Minimum Redemption:** `100 CMXGOLD` (`1.00g`) or exact integer multiples thereof (`100`, `200`, `500`). Sub-gram physical redemptions are blocked on-chain.
- **999 (24K) Bullion Wafers:** Redeemed weight-for-weight (`100 CMXGOLD = 1g` sealed wafer) plus a flat minting/assay fee.
- **916 (22K) Fine Jewellery:** Customers may convert their `999` token weight into `916` wearable pieces (rings, charms, bracelets) plus the item's transparent **Workmanship Fee** (*upah*) and insured courier charge (if not collected at the shop counter).

---

## 5. Shariah & Governance Alignment (*Bay' al-Sarf* Principles)
- **100% Physical Existence:** No unallocated paper gold or fractional-reserve lending—every `CMXGOLD` corresponds to specific serial-numbered bars in custody.
- **Immediate Constructive Possession (*Qabd Hukmi*):** On-chain settlement assigns immediate ownership rights over allocated bullion weight upon payment completion.
- **Emergency Circuit Breaker:** `set_paused(true)` halts minting, transfers, and burns during security audits or key rotations without affecting existing holder balances.

---

## 6. Commercial Business Model & Treasury Hedging Framework
1. **Wholesale-to-Retail Spread (4%–5% Round-Trip):** Vault reserves are sourced in low-premium `100g–1kg` wholesale `999.9` bars and retailed in `0.01g` fractional units (`+2%` Ask / `-3%` Bid).
2. **916 Jewellery Conversion & Workmanship (*Upah*):** Redemptions into `916 (22K)` jewellery capture transparent workmanship fees plus the `999`-to-`916` purity alloy differential.
3. **P2P Marketplace Treasury Fee (1%):** Every peer-to-peer escrow settlement retains `1%` in `CMXGOLD`, compounding shop treasury gold reserves automatically.
4. **Delta-Neutral Restocking Rule:** Customer inflows are swept into physical wholesale bullion in `100g` tranches to eliminate price-volatility exposure between digital liabilities and physical stock.
5. **Multi-Shop RWA Licensing:** Regional jewellers can onboard as verified vault nodes under a `0.25%` protocol fee.

---

## 7. Smart Contract Methods & Role Governance (`contracts/src/lib.rs`)
- **Custody & Audit:** `init(admin, auditor, treasury)`, `register_bar(bar_code, serial, grams, assay_sha256)`, `attest_bar(bar_code)`, `reserve_ratio_bps()`.
- **SEP-41 Token & Allowances:** `mint(to, amount)`, `transfer(from, to, amount)`, `approve(from, spender, amount)`, `transfer_from(spender, from, to, amount)`, `balance(id)`.
- **Liquidity & Redemption:** `sell_back(holder, amount)` (returns tokens to shop treasury), `redeem_burn(holder, amount)` (burns `100 CMXGOLD` / `1.00g` multiples and deducts vaulted weight).
- **On-Chain P2P Escrow:** `create_p2p_offer(seller, amount)`, `lock_p2p_offer(escrow_id, buyer)`, `release_p2p_offer(escrow_id, caller)` (99% buyer / 1% treasury split), `cancel_p2p_offer(escrow_id, caller)`.
- **Security & Governance:** `set_paused(paused)`, `propose_admin(new_admin)`, `accept_admin()`, plus 4-tier off-chain operational RBAC (`OWNER` → `MANAGER` → `STAFF` → `USER`) separating vault minting (`OWNER`), retail *upah* pricing and Pioneer VIP loyalty governance (`MANAGER`), counter fulfillment and `360×360` product photo uploads (`STAFF`), and Pioneer accumulation (`USER`).

---

## 8. Recurring Gold Auto-Save & Boutique Loyalty Engine
- **Monthly Gold Auto-Save (Pi Subscriptions `#663`, `#664`, `#665`):** Pioneers can automate monthly `CMXGOLD` accumulation via Pi Network Subscriptions (`1.2 π/mo`, `6.0 π/mo`, and `12.0 π/mo`) with `1g`, `5g`, and `10g` savings milestone tracking and three maturity exit paths upon reaching `100.00 CMXGOLD` (`1.00g`): physical `1g` wafer redemption, live spot buyback, or P2P marketplace listing.
- **Dynamic 916/999 Catalogue & Loyalty Flywheel:** Real-time boutique inventory management (`api/catalog.js`) pairs transparent intrinsic gold weight pricing with artisan *upah* fees, `0.25%` `CMXGOLD` loyalty rebates redeemable against future *upah* charges, and tiered Pioneer VIP status (`MEMBER`, `SILVER`, `GOLD`, `SOVEREIGN`).

---

<p align="center">
  <img src="public/bofh-footer.svg" alt="BOFH - bə-NEV-uh-lənt ∨ bæs.tərd" width="260" />
</p>
