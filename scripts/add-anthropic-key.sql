-- The saved Anthropic (Claude) API key, beside the Google and OpenAI ones.
-- Run once against the Neon database BEFORE deploying the code that reads it:
-- every page reads the settings row. Additive: no existing column or value
-- changes, and running it twice is harmless.

ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "anthropic_api_key" text DEFAULT '' NOT NULL;
