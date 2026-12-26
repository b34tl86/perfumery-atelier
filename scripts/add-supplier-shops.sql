-- Suppliers the owner adds in Settings, beside the five the app knows itself.
-- Run once against the Neon database BEFORE deploying the code that reads it:
-- every page reads the settings row. Additive: no existing column or value
-- changes, and running it twice is harmless.

ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "supplier_shops" text DEFAULT '[]' NOT NULL;
