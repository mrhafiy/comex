-- COMEX Jewellers — Neon Serverless Postgres Schema

CREATE TABLE IF NOT EXISTS vault_bars (
  id SERIAL PRIMARY KEY,
  bar_code TEXT UNIQUE NOT NULL,
  serial_number TEXT UNIQUE NOT NULL,
  refinery TEXT NOT NULL,
  grams NUMERIC(10,3) NOT NULL,
  tokens_issued NUMERIC(14,2) NOT NULL,
  vault_location TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  order_code TEXT UNIQUE NOT NULL,
  pi_username TEXT NOT NULL,
  wallet_address TEXT NOT NULL,
  order_type TEXT NOT NULL,
  cmxgold_amount NUMERIC(14,2) NOT NULL,
  item_label TEXT NOT NULL,
  fulfillment_mode TEXT NOT NULL,
  recipient_name TEXT,
  recipient_phone TEXT,
  delivery_address TEXT,
  tx_hash TEXT,
  status TEXT DEFAULT 'PENDING',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS p2p_listings (
  id SERIAL PRIMARY KEY,
  listing_code TEXT UNIQUE NOT NULL,
  seller_username TEXT NOT NULL,
  seller_wallet TEXT NOT NULL,
  cmxgold_amount NUMERIC(14,2) NOT NULL,
  price_per_cmx_usd NUMERIC(10,4) NOT NULL,
  currency TEXT DEFAULT 'USD',
  payment_method TEXT NOT NULL,
  payment_details TEXT NOT NULL,
  buyer_username TEXT,
  buyer_wallet TEXT,
  payment_ref TEXT,
  deposit_tx_hash TEXT,
  release_tx_hash TEXT,
  status TEXT DEFAULT 'OPEN',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shop_staff (
  id SERIAL PRIMARY KEY,
  pi_username TEXT UNIQUE NOT NULL,
  role TEXT DEFAULT 'STAFF',
  added_by TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pioneer_profiles (
  pi_username TEXT PRIMARY KEY,
  tier TEXT DEFAULT 'MEMBER',
  loyalty_cmx NUMERIC(14,4) DEFAULT 0,
  total_orders INTEGER DEFAULT 0,
  total_grams NUMERIC(12,3) DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);
