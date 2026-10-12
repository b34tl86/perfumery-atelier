-- Files attached to a formula or a material. Applied to the database this app
-- runs on (2026-10-12); kept here so another database can be brought to the
-- same shape. Additive, and harmless to run twice.

CREATE TABLE IF NOT EXISTS "attachments" (
  "id" text PRIMARY KEY NOT NULL,
  "parent_type" text DEFAULT 'formula' NOT NULL,
  "parent_id" text NOT NULL,
  "file_name" text NOT NULL,
  "file_type" text NOT NULL,
  "file_size" integer NOT NULL,
  "storage_key" text NOT NULL,
  "data_url" text,
  "label" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "attachments_parent_idx" ON "attachments" ("parent_type", "parent_id");
