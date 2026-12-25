# Database Migrations (`Neon Postgres`)

Run `schema.sql` first for a fresh database, followed by `001`–`007` in order (all statements are idempotent `IF NOT EXISTS`):

- **`schema.sql`** — Base tables (`vault_bars`, `orders`, `p2p_listings`, `shop_staff`, `pioneer_profiles`).
- **`001_core_tables.sql`** — Product catalogue (`catalog_items`) & seed bullion/jewellery items (includes initial `002`/`003` schema consolidation).
- **`004_genesis_314k_perks.sql`** — Genesis 3.14K Wafer Pass mints (`genesis_mints`), perks (`event_perks`), and claims (`perk_claims`).
- **`005_pioneer_crm.sql`** — Pioneer CRM metadata, VIP tiers, and loyalty rebate fields.
- **`006_order_fulfillment_tracking.sql`** — Refinery bar serials, courier tracking numbers, and dispatch notes on `orders`.
- **`007_staff_payroll_rbac.sql`** — 4-role RBAC (`OWNER`, `MANAGER`, `ACCOUNTANT`, `STAFF`), salary/profit-share fields, and `staff_payouts` ledger.
