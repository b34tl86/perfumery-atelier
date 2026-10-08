-- Three display settings: separate row counts for the dashboard's Materials
-- and Compositions tables, and the stock view material lists open on.
-- Run once against the Neon database BEFORE deploying the code that reads
-- them. Additive: no existing column or value changes, and running it twice
-- is harmless.

ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "bench_material_rows" integer DEFAULT 25 NOT NULL;
ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "bench_composition_rows" integer DEFAULT 25 NOT NULL;
ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "materials_default_view" text DEFAULT 'all' NOT NULL;

-- Optional, first run only: start both tables at the single bench figure
-- already chosen in Settings instead of at 25.
-- UPDATE "settings" SET "bench_material_rows" = "bench_rows_per_page", "bench_composition_rows" = "bench_rows_per_page";
