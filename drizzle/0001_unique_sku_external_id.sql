-- Add external_id column for future ERP/import keys
ALTER TABLE "items" ADD COLUMN "external_id" text;

-- Create index on external_id
CREATE INDEX "items_external_id_idx" ON "items" USING btree ("external_id");

-- Add unique constraint on (account_id, sku) to enforce per-account unique SKUs
CREATE UNIQUE INDEX "items_account_id_sku_unique" ON "items" USING btree ("account_id", "sku");
