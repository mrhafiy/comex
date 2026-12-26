CREATE TABLE IF NOT EXISTS vendors (
  id SERIAL PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  shop_name TEXT NOT NULL,
  vendor_type TEXT NOT NULL DEFAULT 'GOLDSMITH_916',
  owner_pi_uid TEXT NOT NULL,
  owner_pi_username TEXT NOT NULL,
  payout_wallet TEXT NOT NULL,
  ssm_reg_encrypted TEXT DEFAULT '',
  whatsapp_encrypted TEXT DEFAULT '',
  commission_bps INTEGER NOT NULL DEFAULT 350,
  security_bond_cmx NUMERIC(14,4) NOT NULL DEFAULT 0,
  holdback_balance_pi NUMERIC(14,4) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'PENDING',
  verified_by TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vendor_branches (
  id SERIAL PRIMARY KEY,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  branch_name TEXT NOT NULL,
  address_label TEXT NOT NULL DEFAULT '',
  lat NUMERIC(10,6),
  lng NUMERIC(10,6),
  counter_qr_token TEXT UNIQUE NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS vendor_members (
  id SERIAL PRIMARY KEY,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id) ON DELETE CASCADE,
  branch_id INTEGER REFERENCES vendor_branches(id) ON DELETE SET NULL,
  pi_uid TEXT DEFAULT '',
  pi_username TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'COUNTER_STAFF',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  invited_by TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(vendor_id, pi_username)
);

ALTER TABLE catalog_items
  ADD COLUMN IF NOT EXISTS vendor_id INTEGER REFERENCES vendors(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS branch_id INTEGER REFERENCES vendor_branches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS stock_state TEXT NOT NULL DEFAULT 'IN_STOCK',
  ADD COLUMN IF NOT EXISTS stock_qty INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS vault_bar_serial TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS nft_asset_code TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS assay_cert_url TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS reserved_by_uid TEXT DEFAULT '',
  ADD COLUMN IF NOT EXISTS reserved_until TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_catalog_vendor_state ON catalog_items(vendor_id, stock_state);

CREATE TABLE IF NOT EXISTS vendor_escrow_orders (
  id SERIAL PRIMARY KEY,
  order_code TEXT UNIQUE NOT NULL,
  vendor_id INTEGER NOT NULL REFERENCES vendors(id),
  branch_id INTEGER REFERENCES vendor_branches(id),
  item_id TEXT NOT NULL REFERENCES catalog_items(id),
  buyer_pi_uid TEXT NOT NULL,
  buyer_pi_username TEXT NOT NULL,
  fulfillment_mode TEXT NOT NULL DEFAULT 'COUNTER_PICKUP',
  gross_pi NUMERIC(14,6) NOT NULL,
  platform_fee_pi NUMERIC(14,6) NOT NULL,
  vendor_net_pi NUMERIC(14,6) NOT NULL,
  payment_txid TEXT DEFAULT '',
  a2u_payout_txid TEXT DEFAULT '',
  handover_pin_hash TEXT NOT NULL,
  packing_video_url TEXT DEFAULT '',
  unboxing_video_url TEXT DEFAULT '',
  escrow_status TEXT NOT NULL DEFAULT 'PAID_ESCROW',
  delivered_at TIMESTAMPTZ,
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_disputes (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL REFERENCES vendor_escrow_orders(id) ON DELETE CASCADE,
  opened_by_username TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  buyer_evidence_url TEXT DEFAULT '',
  vendor_evidence_url TEXT DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  resolution TEXT NOT NULL DEFAULT 'OPEN_FROZEN',
  arbiter_username TEXT DEFAULT '',
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS staff_audit_logs (
  id SERIAL PRIMARY KEY,
  vendor_id INTEGER NOT NULL,
  branch_id INTEGER,
  actor_pi_username TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_ref TEXT DEFAULT '',
  meta_json TEXT DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW()
);
