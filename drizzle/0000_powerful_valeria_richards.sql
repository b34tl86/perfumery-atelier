CREATE TABLE "accords" (
	"id" text PRIMARY KEY NOT NULL,
	"deleted_at" timestamp with time zone,
	"name" text NOT NULL,
	"family" text DEFAULT 'woody' NOT NULL,
	"classification" text DEFAULT 'Original',
	"status" text DEFAULT 'concept' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"parent_id" text,
	"description" text,
	"components" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "batches" (
	"id" text PRIMARY KEY NOT NULL,
	"formula_id" text NOT NULL,
	"code" text NOT NULL,
	"date" text NOT NULL,
	"volume_ml" double precision DEFAULT 50 NOT NULL,
	"concentration" double precision DEFAULT 20 NOT NULL,
	"density" double precision DEFAULT 0.87 NOT NULL,
	"packaging_cost" double precision DEFAULT 0 NOT NULL,
	"units" integer DEFAULT 1 NOT NULL,
	"deductions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "evaluations" (
	"id" text PRIMARY KEY NOT NULL,
	"formula_id" text NOT NULL,
	"date" text NOT NULL,
	"timepoint" double precision DEFAULT 0 NOT NULL,
	"substrate" text DEFAULT 'blotter' NOT NULL,
	"rating" integer DEFAULT 5 NOT NULL,
	"impression" text DEFAULT '' NOT NULL,
	"action" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feed_items" (
	"id" text PRIMARY KEY NOT NULL,
	"feed_id" text NOT NULL,
	"title" text NOT NULL,
	"link" text NOT NULL,
	"author" text,
	"summary" text,
	"image" text,
	"published_at" timestamp with time zone NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "feeds" (
	"id" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"url" text NOT NULL,
	"kind" text DEFAULT 'rss' NOT NULL,
	"category" text DEFAULT 'general' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_fetched_at" timestamp with time zone,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "formulas" (
	"id" text PRIMARY KEY NOT NULL,
	"deleted_at" timestamp with time zone,
	"name" text NOT NULL,
	"code" text,
	"version" integer DEFAULT 1 NOT NULL,
	"parent_id" text,
	"status" text DEFAULT 'concept' NOT NULL,
	"classification" text DEFAULT 'Original' NOT NULL,
	"concentration" double precision DEFAULT 20 NOT NULL,
	"components" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"brief" text,
	"image_url" text,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "fx_rates" (
	"code" text PRIMARY KEY NOT NULL,
	"aed_per_unit" double precision NOT NULL,
	"manual" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ingredients" (
	"id" text PRIMARY KEY NOT NULL,
	"deleted_at" timestamp with time zone,
	"name" text NOT NULL,
	"synonym" text,
	"cas" text,
	"type" text DEFAULT 'aroma-chemical' NOT NULL,
	"family" text DEFAULT 'woody' NOT NULL,
	"classification" text DEFAULT 'Original',
	"status" text DEFAULT 'concept' NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"parent_id" text,
	"note" text DEFAULT 'heart' NOT NULL,
	"impact" integer DEFAULT 5 NOT NULL,
	"tenacity" double precision DEFAULT 24 NOT NULL,
	"dilution" double precision DEFAULT 10 NOT NULL,
	"solvent" text,
	"dilutions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"ifra_limit" double precision,
	"supplier" text,
	"suppliers" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"price_per_g" double precision DEFAULT 0 NOT NULL,
	"stock_g" double precision DEFAULT 0 NOT NULL,
	"reorder_g" double precision DEFAULT 0 NOT NULL,
	"descriptors" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tags" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"description" text,
	"origin" text,
	"maker" text,
	"colour" text,
	"solubility" text,
	"usage_notes" text,
	"safety_notes" text,
	"pyramid_icon" text,
	"price_currency" text,
	"price_original" double precision,
	"organ_location" text,
	"lot_number" text,
	"expiry_date" text,
	"last_used_at" timestamp with time zone,
	"owned" boolean DEFAULT true NOT NULL,
	"notes" text,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inspired_oils" (
	"id" text PRIMARY KEY NOT NULL,
	"deleted_at" timestamp with time zone,
	"name" text NOT NULL,
	"description" text,
	"supplier" text,
	"quantity" double precision DEFAULT 0 NOT NULL,
	"price" double precision DEFAULT 0 NOT NULL,
	"date" timestamp with time zone DEFAULT now() NOT NULL,
	"target_volume" double precision DEFAULT 50 NOT NULL,
	"concentrate_percent" double precision DEFAULT 30 NOT NULL,
	"bottle_cost" double precision DEFAULT 2.5 NOT NULL,
	"box_cost" double precision DEFAULT 1.25 NOT NULL,
	"labor_cost" double precision DEFAULT 0.85 NOT NULL,
	"overhead_percent" double precision DEFAULT 12 NOT NULL,
	"target_margin" double precision DEFAULT 70 NOT NULL,
	"additives" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" text PRIMARY KEY DEFAULT 'settings' NOT NULL,
	"alcohol_price_per_g" double precision DEFAULT 0.012 NOT NULL,
	"maceration_days" integer DEFAULT 28 NOT NULL,
	"lot_prefix" text DEFAULT 'LOT-' NOT NULL,
	"lot_next_number" integer DEFAULT 1000 NOT NULL,
	"table_rows_per_page" integer DEFAULT 25 NOT NULL,
	"custom_fixatives" text DEFAULT 'Iso E Super, Ambroxan, Ambrocenide, Javanol, Galaxolide, Ethylene Brassylate, Fixateur 505' NOT NULL,
	"profile_name" text DEFAULT '' NOT NULL,
	"profile_email" text DEFAULT '' NOT NULL,
	"profile_phone" text DEFAULT '' NOT NULL,
	"profile_avatar" text DEFAULT '' NOT NULL,
	"profile_language" text DEFAULT 'en' NOT NULL,
	"profile_timezone" text DEFAULT 'Asia/Dubai' NOT NULL
);
--> statement-breakpoint
ALTER TABLE "batches" ADD CONSTRAINT "batches_formula_id_formulas_id_fk" FOREIGN KEY ("formula_id") REFERENCES "public"."formulas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "evaluations" ADD CONSTRAINT "evaluations_formula_id_formulas_id_fk" FOREIGN KEY ("formula_id") REFERENCES "public"."formulas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feed_items" ADD CONSTRAINT "feed_items_feed_id_feeds_id_fk" FOREIGN KEY ("feed_id") REFERENCES "public"."feeds"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "batches_formula_idx" ON "batches" USING btree ("formula_id");--> statement-breakpoint
CREATE INDEX "evaluations_formula_idx" ON "evaluations" USING btree ("formula_id");--> statement-breakpoint
CREATE INDEX "feed_items_published_idx" ON "feed_items" USING btree ("published_at");--> statement-breakpoint
CREATE INDEX "feeds_enabled_idx" ON "feeds" USING btree ("enabled");--> statement-breakpoint
CREATE INDEX "formulas_status_idx" ON "formulas" USING btree ("status");--> statement-breakpoint
CREATE INDEX "ingredients_name_idx" ON "ingredients" USING btree ("name");--> statement-breakpoint
CREATE INDEX "ingredients_family_idx" ON "ingredients" USING btree ("family");--> statement-breakpoint
CREATE INDEX "ingredients_note_idx" ON "ingredients" USING btree ("note");