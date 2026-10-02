/**
 * Multi-tenant demo seed orchestrator
 * 
 * Supports "wipe and reseed" flow - deletes all existing data before seeding.
 * 
 * Usage: npm run db:seed
 */

import { drizzle, PostgresJsDatabase } from "drizzle-orm/postgres-js";
import { createPgClient } from "../connection";
import * as schema from "../schema";
import { sql } from "drizzle-orm";

import { seedBeerDistributor } from "./beer-distributor";
import { seedCStore } from "./c-store";
import { seedGrocery } from "./grocery";
import { seedWineSpirits } from "./wine-spirits";
import { seedShopifyRetailer } from "./shopify-retailer";

import type { TenantSeed, TenantSeedResult } from "./types";

export type DrizzleClient = PostgresJsDatabase<typeof schema>;

const connectionString = process.env.DATABASE_URL!;

if (!connectionString) {
  console.error("DATABASE_URL environment variable is required");
  process.exit(1);
}

const client = createPgClient(connectionString);
const db: DrizzleClient = drizzle(client, { schema });

const tenants: TenantSeed[] = [
  {
    name: "Beer Distributor",
    description: "Valley Beverage Distributors - wholesaler with catalog, retail doors, and account pricing",
    seed: seedBeerDistributor,
  },
  {
    name: "C-Store",
    description: "Quick Mart - independent convenience store with smaller catalog",
    seed: seedCStore,
  },
  {
    name: "Grocery",
    description: "Fresh Valley Market - grocery store with produce/dairy/deli catalog",
    seed: seedGrocery,
  },
  {
    name: "Wine & Spirits",
    description: "Premium Spirits Co - wine/spirits distributor showcasing premium goods",
    seed: seedWineSpirits,
  },
  {
    name: "Shopify Retailer",
    description: "Trendy Threads - retailer importing catalog from Shopify product export",
    seed: seedShopifyRetailer,
  },
];

async function wipeDatabase(db: DrizzleClient): Promise<void> {
  console.log("🗑️  Wiping existing data...");
  
  await db.delete(schema.projectItems);
  await db.delete(schema.projects);
  await db.delete(schema.retails);
  await db.delete(schema.customers);
  await db.delete(schema.items);
  await db.delete(schema.packages);
  await db.delete(schema.brands);
  await db.delete(schema.users);
  await db.delete(schema.accounts);
  
  console.log("✓ Database wiped\n");
}

async function seed(): Promise<void> {
  console.log("🌱 Starting multi-tenant demo seed...\n");
  console.log("⚠️  WARNING: This will DELETE all existing data and create fresh demo tenants.\n");

  await wipeDatabase(db);

  const results: TenantSeedResult[] = [];

  for (const tenant of tenants) {
    console.log(`━━━ ${tenant.name} ━━━`);
    console.log(`    ${tenant.description}\n`);
    
    const result = await tenant.seed({ db });
    results.push(result);
    
    console.log(`    ✓ Created: ${result.stats.brands} brands, ${result.stats.packages} packages, ${result.stats.items} items`);
    console.log(`    ✓ Doors: ${result.stats.customers} customers, ${result.stats.retails} retail prices`);
    console.log(`    ✓ Projects: ${result.stats.projects} projects, ${result.stats.projectItems} project items\n`);
  }

  console.log("\n✅ Multi-tenant seed completed successfully!\n");
  
  console.log("╔══════════════════════════════════════════════════════════════════════╗");
  console.log("║                         DEMO CREDENTIALS                             ║");
  console.log("╠══════════════════════════════════════════════════════════════════════╣");
  
  for (const result of results) {
    const paddedName = result.tenantName.padEnd(25);
    const paddedEmail = result.email.padEnd(35);
    console.log(`║ ${paddedName} ${paddedEmail} ║`);
    console.log(`║                           Password: demo123                         ║`);
    console.log("╠══════════════════════════════════════════════════════════════════════╣");
  }
  
  console.log("╚══════════════════════════════════════════════════════════════════════╝");
  
  console.log("\n📋 Quick start: Sign in → Projects → Preview → Download PDF\n");

  await client.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
