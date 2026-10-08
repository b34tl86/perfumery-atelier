-- Accounts for Atelier's sign-in. Run once against the Neon database
-- (Neon console → SQL Editor). Additive: no existing table or row is touched,
-- and running it twice is harmless.

CREATE TABLE IF NOT EXISTS "users" (
  "id" text PRIMARY KEY NOT NULL,
  "email" text NOT NULL,
  "name" text DEFAULT '' NOT NULL,
  "password_hash" text NOT NULL,
  "role" text DEFAULT 'owner' NOT NULL,
  "session_version" integer DEFAULT 1 NOT NULL,
  "failed_attempts" integer DEFAULT 0 NOT NULL,
  "locked_until" timestamp with time zone,
  "last_login_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "users_email_unique" UNIQUE("email")
);

-- Only one owner can ever exist, which is what closes registration after the
-- first account even if two sign-ups arrive at the same moment.
CREATE UNIQUE INDEX IF NOT EXISTS "users_one_owner_idx" ON "users" USING btree ("role") WHERE "users"."role" = 'owner';
