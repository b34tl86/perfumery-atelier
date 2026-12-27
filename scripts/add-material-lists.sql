-- Names the owner adds or keeps in Settings > Material lists.
-- Run once against the Neon database. Until then every page works, but changes
-- to a list cannot be saved. Additive: no existing column or value changes,
-- and running it twice is harmless.

ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "material_lists" text DEFAULT '{}' NOT NULL;
