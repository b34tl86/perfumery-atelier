-- The day a batch was marked done, once bottled (#11).
-- A database needs it BEFORE the code that reads it: Production reads every
-- column of a batch. Additive: no existing column or value changes, batches
-- already there keep NULL, meaning not done, and running it twice is harmless.

ALTER TABLE "batches" ADD COLUMN IF NOT EXISTS "done_on" text;
