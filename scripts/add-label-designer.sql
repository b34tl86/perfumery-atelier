-- Label designer: saved label templates, uploaded brand fonts and images, and
-- the print font/logo chosen in Settings. Run once against the Neon database
-- BEFORE deploying the code that reads them. Additive: no existing column or
-- value changes, and running it twice is harmless.

CREATE TABLE IF NOT EXISTS "label_templates" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "paper" jsonb NOT NULL,
  "layout" jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS "brand_assets" (
  "id" text PRIMARY KEY NOT NULL,
  "kind" text NOT NULL,
  "name" text NOT NULL,
  "mime" text NOT NULL,
  "data_url" text NOT NULL,
  "size" integer NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "print_font_id" text;
ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "print_logo_id" text;
