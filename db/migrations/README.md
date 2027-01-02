# Database Migrations (`Neon Postgres`)

For a fresh database, run every file here in number order. All statements are idempotent (`IF NOT EXISTS`).

- **`000_base_tables.sql`** — Base tables (`vault_bars`, `orders`, `p2p_listings`, `shop_staff`, `pioneer_profiles`).
- **`001_core_tables.sql`** — Product catalogue (`catalog_items`) & seed bullion/jewellery items (includes initial `002`/`003` schema consolidation).
- **`004_genesis_314k_perks.sql`** — Genesis 3.14K Wafer Pass mints (`genesis_mints`), perks (`event_perks`), and claims (`perk_claims`).
- **`005_pioneer_crm.sql`** — Pioneer CRM metadata, VIP tiers, and loyalty rebate fields.
- **`006_order_fulfillment_tracking.sql`** — Refinery bar serials, courier tracking numbers, and dispatch notes on `orders`.
- **`007_staff_payroll_rbac.sql`** — 4-role RBAC (`OWNER`, `MANAGER`, `ACCOUNTANT`, `STAFF`), salary/profit-share fields, and `staff_payouts` ledger.
- **`008_multivendor_guild_escrow.sql`** — Vendors, branches, escrow orders, disputes, and staff audit log.
- **`009_payment_safety.sql`** — One-time-use record for Pi payments and vault deposits. **Run before deploying the code that needs it.**
- **`010_store_plan_end.sql`** — End date of a paid store plan.
- **`011_order_review_flag.sql`** — Why an order is waiting for a manual check.
