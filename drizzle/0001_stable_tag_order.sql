ALTER TABLE "import_price_changes" ADD COLUMN "row_index" integer;--> statement-breakpoint
ALTER TABLE "project_items" ADD COLUMN "position" bigserial NOT NULL;--> statement-breakpoint
-- Hand-added: ADD COLUMN bigserial numbers existing rows in heap order. Renumber
-- them in the order they printed before (created_at, then id) so existing
-- projects keep their current order, then move the sequence past them.
UPDATE "project_items" AS pi SET "position" = o.rn
FROM (SELECT "id", row_number() OVER (ORDER BY "created_at", "id") AS rn FROM "project_items") AS o
WHERE pi."id" = o."id";--> statement-breakpoint
SELECT setval(pg_get_serial_sequence('"project_items"', 'position'), COALESCE((SELECT max("position") FROM "project_items"), 0) + 1, false);
