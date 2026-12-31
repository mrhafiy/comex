-- Structured review reason for orders needing manual wallet/payment verification (replaces label prefix hacks).
ALTER TABLE orders ADD COLUMN IF NOT EXISTS review_reason TEXT;
