-- When a paid store plan ends. The app also adds this column by itself on first use.
ALTER TABLE vendors ADD COLUMN IF NOT EXISTS plan_until TIMESTAMPTZ;
