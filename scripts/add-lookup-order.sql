-- Which sources a material lookup uses, and in what order (Settings > Lookup order).
-- Run on 27 December 2026. A new database needs it BEFORE the code that reads
-- it: every page reads the settings row. Additive: no existing column or value
-- changes, and running it twice is harmless.

ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "lookup_order" text DEFAULT '{}' NOT NULL;
