-- Migration 0005: record new items per import for Print changed (#55).
-- New items get a row with is_new = true and no old price. Existing rows are unchanged.
ALTER TABLE "import_price_changes" ALTER COLUMN "old_price" DROP NOT NULL;
ALTER TABLE "import_price_changes" ADD COLUMN "is_new" boolean DEFAULT false NOT NULL;
