-- Orders, customers, bottles that left a batch, and selling prices (#15).
-- A database needs it BEFORE the code that reads it: Orders, Production and the
-- backup read these tables. Additive: it only adds new, empty tables and their
-- indexes, and running it twice is harmless.

CREATE TABLE IF NOT EXISTS "customers" (
  "id" text PRIMARY KEY NOT NULL,
  "name" text NOT NULL,
  "phone" text,
  "email" text,
  "address" text,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "orders" (
  "id" text PRIMARY KEY NOT NULL,
  "number" integer NOT NULL UNIQUE,
  "date" text NOT NULL,
  "customer_id" text REFERENCES "customers"("id") ON DELETE SET NULL,
  "channel" text NOT NULL,
  "status" text DEFAULT 'open' NOT NULL,
  "delivered_on" text,
  "paid_on" text,
  "payment_method" text,
  "refunded_on" text,
  "discount_aed" double precision DEFAULT 0 NOT NULL,
  "shipping_aed" double precision DEFAULT 0 NOT NULL,
  "vat_aed" double precision DEFAULT 0 NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "order_items" (
  "id" text PRIMARY KEY NOT NULL,
  "order_id" text NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "position" integer DEFAULT 0 NOT NULL,
  "perfume_kind" text NOT NULL,
  "perfume_id" text NOT NULL,
  "label" text NOT NULL,
  "volume_ml" double precision NOT NULL,
  "qty" integer NOT NULL,
  "unit_price_aed" double precision NOT NULL
);

CREATE TABLE IF NOT EXISTS "bottle_moves" (
  "id" text PRIMARY KEY NOT NULL,
  "lot_kind" text NOT NULL,
  "lot_id" text NOT NULL,
  "reason" text NOT NULL,
  "units" integer NOT NULL,
  "order_item_id" text REFERENCES "order_items"("id") ON DELETE CASCADE,
  "unit_cost_aed" double precision NOT NULL,
  "unpriced" integer DEFAULT 0 NOT NULL,
  "date" text NOT NULL,
  "note" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "selling_prices" (
  "id" text PRIMARY KEY NOT NULL,
  "price_aed" double precision NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "orders_customer_idx" ON "orders" ("customer_id");
CREATE INDEX IF NOT EXISTS "order_items_order_idx" ON "order_items" ("order_id");
CREATE INDEX IF NOT EXISTS "bottle_moves_lot_idx" ON "bottle_moves" ("lot_kind", "lot_id");
