-- Diluted bottles: how much of each made-up solution is left, and which lines
-- of the stock history belong to a bottle rather than to the neat material.
-- Run once against the Neon database BEFORE deploying the code that reads
-- them. Additive: no existing column or value changes, and running it twice is
-- harmless.

CREATE TABLE IF NOT EXISTS "dilution_bottles" (
  "id" text PRIMARY KEY NOT NULL,
  "ingredient_id" text NOT NULL REFERENCES "ingredients" ("id") ON DELETE CASCADE,
  "percent" double precision NOT NULL,
  "stock_g" double precision DEFAULT 0 NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "dilution_bottles_ingredient_idx" ON "dilution_bottles" ("ingredient_id");

ALTER TABLE "stock_transactions" ADD COLUMN IF NOT EXISTS "dilution" double precision;
