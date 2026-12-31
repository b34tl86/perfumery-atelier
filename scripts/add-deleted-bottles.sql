-- Deleted batches and bottling runs, kept for the Deleted items page.
-- A database needs it BEFORE the code that reads it: deleting bottles, automatic
-- batch codes, Deleted items and the backup use this table. Additive: it only adds
-- one new, empty table, and running it twice is harmless.

CREATE TABLE IF NOT EXISTS "deleted_bottles" (
  "id" text PRIMARY KEY NOT NULL,
  "kind" text NOT NULL,
  "record" jsonb NOT NULL,
  "deleted_at" timestamp with time zone DEFAULT now() NOT NULL
);
