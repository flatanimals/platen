-- Migration 0002: Import price change tracking
-- Depends on: accounts, items tables
-- Note: This migration adds new tables only. The items.sku_generated and
-- items.compare_at_price columns are added by #22 via db:push (no migration file).
-- This migration applies cleanly on top of #22's schema changes.

-- Create imports table for tracking import operations
CREATE TABLE "imports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "account_id" uuid NOT NULL REFERENCES "accounts"("id") ON DELETE CASCADE,
  "format" text NOT NULL,
  "file_name" text,
  "items_created" decimal(10, 0) DEFAULT '0' NOT NULL,
  "items_updated" decimal(10, 0) DEFAULT '0' NOT NULL,
  "prices_changed" decimal(10, 0) DEFAULT '0' NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

-- Create import_price_changes table for tracking price changes per import
CREATE TABLE "import_price_changes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "import_id" uuid NOT NULL REFERENCES "imports"("id") ON DELETE CASCADE,
  "item_id" uuid NOT NULL REFERENCES "items"("id") ON DELETE CASCADE,
  "old_price" decimal(10, 2) NOT NULL,
  "new_price" decimal(10, 2) NOT NULL,
  "created_at" timestamp DEFAULT now() NOT NULL
);

-- Create index for efficient lookup of price changes by import
CREATE INDEX "import_price_changes_import_id_idx" ON "import_price_changes" USING btree ("import_id");
