-- Migration 0004: accounts.skin (#49)
-- Depends on: accounts table
--
-- The tenant's wording skin. 'distributor' says Account / retail door;
-- 'retailer' (Shopify merchants) says Store. Set on the tenant row so the
-- wording is the same across the whole tenant (Shopify Locations become
-- stores inside the merchant's tenant). Wording only; no behavior change.

ALTER TABLE "accounts" ADD COLUMN "skin" text DEFAULT 'distributor' NOT NULL;
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_skin_check" CHECK ("skin" IN ('distributor', 'retailer'));

-- Backfill: none. Every existing tenant keeps 'distributor'; the Shopify demo
-- seed sets 'retailer', and the Shopify install will set it when it lands.
