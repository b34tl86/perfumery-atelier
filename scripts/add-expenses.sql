-- What the business spends (#43).
-- A database needs it BEFORE the code that reads it: Finance, undoing a delivery
-- and the backup read this table. Additive: it only adds one new, empty table and
-- its indexes, and running it twice is harmless.

CREATE TABLE IF NOT EXISTS "expenses" (
  "id" text PRIMARY KEY NOT NULL,
  "date" text NOT NULL,
  "category" text NOT NULL,
  "vendor" text,
  "amount" double precision NOT NULL,
  "currency" text DEFAULT 'AED' NOT NULL,
  "amount_aed" double precision NOT NULL,
  "vat_aed" double precision DEFAULT 0 NOT NULL,
  "ref_type" text,
  "ref_id" text,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
CREATE INDEX IF NOT EXISTS "expenses_date_idx" ON "expenses" ("date");
CREATE INDEX IF NOT EXISTS "expenses_ref_idx" ON "expenses" ("ref_id");
