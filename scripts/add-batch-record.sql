-- What each production batch was made from, and its prices on the day (#3).
-- A database needs it BEFORE the code that reads it: Production reads every
-- column of a batch. Additive: no existing column or value changes, batches
-- already there keep NULL and are shown as estimates, and running it twice is
-- harmless.

ALTER TABLE "batches" ADD COLUMN IF NOT EXISTS "made" jsonb;
