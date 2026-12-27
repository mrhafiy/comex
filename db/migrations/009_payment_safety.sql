-- Run this on Neon BEFORE deploying the matching code.
CREATE TABLE IF NOT EXISTS used_payments (
  payment_id TEXT NOT NULL,
  purpose TEXT NOT NULL,
  pi_username TEXT NOT NULL,
  verified BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (payment_id, purpose)
);

-- A gold deposit can back only one P2P offer.
-- If this fails, two existing offers share a deposit: review them, then run it again.
CREATE UNIQUE INDEX IF NOT EXISTS idx_p2p_deposit_once
  ON p2p_listings (LOWER(deposit_tx_hash))
  WHERE deposit_tx_hash <> 'INSTANT_ESCROW';
