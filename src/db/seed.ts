/**
 * Multi-tenant demo seed entry point
 * 
 * This file re-exports the modular seed system from ./seeds/index.ts
 * 
 * Usage: npm run db:seed
 * 
 * WARNING: This will DELETE all existing data and create fresh demo tenants.
 * 
 * Demo tenants created:
 * 1. Beer Distributor (Valley Beverage Distributors)
 * 2. C-Store (Quick Mart)
 * 3. Grocery (Fresh Valley Market)
 * 4. Wine & Spirits (Premium Spirits Co)
 * 5. Shopify Retailer (Trendy Threads)
 * 
 * See docs/engineering/demo-seeds.md for full documentation.
 */

import "./seeds/index";
