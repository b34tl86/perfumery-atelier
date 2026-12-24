-- Inspired oil stock: how much of each oil bottling has used, whether an oil
-- is still unbottled concentrate from the weigh bench, and the bottling runs
-- themselves. Run once against the Neon database BEFORE deploying the code
-- that reads them. Additive: no existing column or value changes, and running
-- it twice is harmless.

ALTER TABLE "inspired_oils" ADD COLUMN IF NOT EXISTS "used_quantity" double precision DEFAULT 0 NOT NULL;
ALTER TABLE "inspired_oils" ADD COLUMN IF NOT EXISTS "concentrate_only" boolean DEFAULT false NOT NULL;

CREATE TABLE IF NOT EXISTS "inspired_oil_runs" (
  "id" text PRIMARY KEY NOT NULL,
  "inspired_oil_id" text NOT NULL REFERENCES "inspired_oils" ("id") ON DELETE CASCADE,
  "code" text NOT NULL,
  "date" text NOT NULL,
  "units" integer DEFAULT 1 NOT NULL,
  "volume_ml" double precision DEFAULT 50 NOT NULL,
  "concentrate_percent" double precision DEFAULT 30 NOT NULL,
  "oil_used_ml" double precision DEFAULT 0 NOT NULL,
  "taken_oil_ml" double precision DEFAULT 0 NOT NULL,
  "alcohol_used_ml" double precision DEFAULT 0 NOT NULL,
  "deductions" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "inspired_oil_runs_oil_idx" ON "inspired_oil_runs" ("inspired_oil_id");
