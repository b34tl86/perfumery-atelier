-- What a delivery was: its price, supplier, lot and expiry (#9).
-- A database needs it BEFORE the code that reads it: a material's stock history
-- reads every column. Additive: no existing column or value changes, lines
-- already there keep NULL, and running it twice is harmless.

ALTER TABLE "stock_transactions" ADD COLUMN IF NOT EXISTS "delivery" jsonb;
