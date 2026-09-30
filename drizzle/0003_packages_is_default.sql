-- Migration 0003: packages.is_default (#44)
-- Depends on: packages table
--
-- A default package is the brand-level package the Shopify importer creates
-- for a "Default Title" variant (no options). It only links the item to its
-- brand (items reach a brand through packages.brand_id); it is not a real
-- package, so tags and "Brand / Package" cells show just the brand.

ALTER TABLE "packages" ADD COLUMN "is_default" boolean DEFAULT false NOT NULL;

-- Backfill: intentionally none (no-op).
-- Only packages created by the importer for Default Title items may be
-- flagged, and #59 is the first code that creates them, so no such packages
-- exist yet. Seeded packages (including ones named after their brand) must
-- never be flagged, so every existing row keeps the default of false.
