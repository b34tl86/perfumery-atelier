-- The owner's own label for an inspired oil. Already applied to the database
-- this app runs on (2026-10-09); kept here so another database can be brought
-- to the same shape. Additive, and harmless to run twice.

ALTER TABLE "inspired_oils" ADD COLUMN IF NOT EXISTS "internal_name" text;
