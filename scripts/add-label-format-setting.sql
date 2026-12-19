-- The format batch labels print on: an A4 sheet of 21 (a4-21) or a 62 x 29 mm
-- thermal roll (roll-62x29). Run once against the Neon database BEFORE
-- deploying the code that reads it: Settings saves write this column.
-- Additive: no existing column or value changes, and running it twice is
-- harmless.

ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "label_format" text DEFAULT 'a4-21' NOT NULL;
