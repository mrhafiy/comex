CREATE TABLE IF NOT EXISTS event_perks (
  event_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  perk_type TEXT NOT NULL,
  discount_bps INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS perk_claims (
  id BIGSERIAL PRIMARY KEY,
  event_id TEXT NOT NULL REFERENCES event_perks(event_id) ON DELETE RESTRICT,
  token_id INTEGER NOT NULL CHECK (token_id >= 1 AND token_id <= 3140),
  pi_uid TEXT NOT NULL,
  wallet_pubkey TEXT NOT NULL,
  ledger_seq BIGINT,
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (event_id, token_id)
);

INSERT INTO event_perks (event_id, title, perk_type, discount_bps, active)
VALUES ('GENESIS-314K-LAUNCH', 'Genesis 3.14K Wafer Zero-Spread Mint Pass', 'FEE_WAIVER', 100, TRUE)
ON CONFLICT (event_id) DO NOTHING;

CREATE TABLE IF NOT EXISTS genesis_mints (
  payment_id TEXT PRIMARY KEY,
  token_id INTEGER UNIQUE NOT NULL CHECK (token_id >= 1 AND token_id <= 3140),
  pi_uid TEXT NOT NULL,
  wallet_pubkey TEXT NOT NULL,
  tx_hash TEXT NOT NULL,
  minted_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
