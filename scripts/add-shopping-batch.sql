-- The name of the batch a material is bought in, on the shopping list.
-- A database needs it BEFORE the code that reads it: Shopping and the backup
-- read every column. Additive: no existing column or value changes, lines
-- already there keep NULL, and running it twice is harmless.

ALTER TABLE "shopping_lines" ADD COLUMN IF NOT EXISTS "batch" text;
