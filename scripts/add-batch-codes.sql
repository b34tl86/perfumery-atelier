-- The form of the automatic batch codes, chosen in Settings.
-- Run once against the Neon database BEFORE deploying the code that reads
-- them. Additive: no existing column or value changes, and running it twice
-- is harmless.

ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "production_code" text DEFAULT 'PRO-YYYYMMDD-####' NOT NULL;
ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "oil_code" text DEFAULT 'OIL-YYYYMMDD-####' NOT NULL;
