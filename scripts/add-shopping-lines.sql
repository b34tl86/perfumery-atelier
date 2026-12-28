-- The shopping list: ordered marks, the batch plan, supplier choices, skipped
-- and deleted rows (#5). A database needs it BEFORE the code that reads it:
-- Shopping and the backup read this table. Additive: it only adds one new,
-- empty table, and running it twice is harmless.

CREATE TABLE IF NOT EXISTS "shopping_lines" (
  "id" text PRIMARY KEY NOT NULL,
  "plan_type" text,
  "plan_g" double precision,
  "ordered" boolean DEFAULT false NOT NULL,
  "ordered_on" text,
  "ordered_g" double precision,
  "ordered_from" text,
  "supplier" text,
  "skipped" boolean DEFAULT false NOT NULL,
  "removed" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
