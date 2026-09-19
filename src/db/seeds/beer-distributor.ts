/**
 * Beer Distributor Tenant Seed
 * 
 * Valley Beverage Distributors - a wholesale beer distributor serving retail accounts.
 * 
 * Features demonstrated:
 * - Full catalog hierarchy (brands → packages → items)
 * - Multiple retail doors (customers) including independent + chain stores
 * - Per-account retail pricing
 * - Account-linked project with quantities
 */

import { hash } from "bcryptjs";
import * as schema from "../schema";
import type { SeedContext, TenantSeedResult } from "./types";

export async function seedBeerDistributor(ctx: SeedContext): Promise<TenantSeedResult> {
  const { db } = ctx;
  const password = "demo123";
  const passwordHash = await hash(password, 12);

  // Create account
  const [account] = await db
    .insert(schema.accounts)
    .values({ name: "Valley Beverage Distributors" })
    .returning();

  // Create owner user
  await db.insert(schema.users).values({
    accountId: account.id,
    email: "beer@demo.platen.app",
    passwordHash,
    name: "Mike Rodriguez",
    isOwner: true,
  });

  // Create beer brands
  const brandData = [
    {
      name: "Sierra Nevada",
      description: "California craft brewery",
      manufacturerName: "Sierra Nevada Brewing Co.",
    },
    {
      name: "Lagunitas",
      description: "Craft beer from Petaluma",
      manufacturerName: "Lagunitas Brewing Company",
    },
    {
      name: "New Belgium",
      description: "Employee-owned craft brewery",
      manufacturerName: "New Belgium Brewing",
    },
    {
      name: "Founders",
      description: "Michigan craft brewery",
      manufacturerName: "Founders Brewing Co.",
    },
    {
      name: "Stone",
      description: "San Diego craft brewery",
      manufacturerName: "Stone Brewing",
    },
  ];

  const brands = await db
    .insert(schema.brands)
    .values(brandData.map((b) => ({ ...b, accountId: account.id })))
    .returning();

  // Create packages for each brand
  const packagesData = [
    // Sierra Nevada
    { brandId: brands[0].id, name: "6-Pack Bottles", size: "6", unit: "pk", description: "6 x 12oz bottles" },
    { brandId: brands[0].id, name: "12-Pack Cans", size: "12", unit: "pk", description: "12 x 12oz cans" },
    { brandId: brands[0].id, name: "24-Pack Case", size: "24", unit: "cs", description: "24 x 12oz cans" },
    // Lagunitas
    { brandId: brands[1].id, name: "6-Pack Bottles", size: "6", unit: "pk", description: "6 x 12oz bottles" },
    { brandId: brands[1].id, name: "12-Pack Cans", size: "12", unit: "pk", description: "12 x 12oz cans" },
    // New Belgium
    { brandId: brands[2].id, name: "6-Pack Cans", size: "6", unit: "pk", description: "6 x 12oz cans" },
    { brandId: brands[2].id, name: "12-Pack Bottles", size: "12", unit: "pk", description: "12 x 12oz bottles" },
    // Founders
    { brandId: brands[3].id, name: "4-Pack Bottles", size: "4", unit: "pk", description: "4 x 12oz bottles" },
    { brandId: brands[3].id, name: "15-Pack Cans", size: "15", unit: "pk", description: "15 x 12oz cans" },
    // Stone
    { brandId: brands[4].id, name: "6-Pack Cans", size: "6", unit: "pk", description: "6 x 12oz cans" },
    { brandId: brands[4].id, name: "12-Pack Bottles", size: "12", unit: "pk", description: "12 x 12oz bottles" },
  ];

  const packages = await db
    .insert(schema.packages)
    .values(packagesData.map((p) => ({ ...p, accountId: account.id })))
    .returning();

  // Create items with UPCs
  const itemsData = [
    // Sierra Nevada (packages 0-2)
    { name: "Pale Ale", sku: "SN-PA-6PK", price: "11.99", upc: "075490001021", description: "Classic pale ale", packageId: packages[0].id },
    { name: "Pale Ale", sku: "SN-PA-12PK", price: "19.99", upc: "075490001038", description: "Classic pale ale", packageId: packages[1].id },
    { name: "Torpedo Extra IPA", sku: "SN-TOR-6PK", price: "12.49", upc: "075490001045", description: "Extra IPA", packageId: packages[0].id },
    { name: "Hazy Little Thing", sku: "SN-HLT-12PK", price: "21.99", upc: "075490001052", description: "Hazy IPA", packageId: packages[1].id },
    { name: "Celebration Ale", sku: "SN-CEL-24CS", price: "39.99", upc: "075490001069", description: "Seasonal fresh hop ale", packageId: packages[2].id },
    // Lagunitas (packages 3-4)
    { name: "IPA", sku: "LAG-IPA-6PK", price: "12.99", upc: "066425300018", description: "India Pale Ale", packageId: packages[3].id },
    { name: "Little Sumpin' Sumpin'", sku: "LAG-LS-12PK", price: "18.99", upc: "066425300025", description: "Wheat ale with hops", packageId: packages[4].id },
    { name: "A Little Sumpin' Extra", sku: "LAG-LSE-6PK", price: "13.49", upc: "066425300032", description: "Imperial wheat ale", packageId: packages[3].id },
    // New Belgium (packages 5-6)
    { name: "Fat Tire Amber", sku: "NB-FT-6PK", price: "10.99", upc: "717941100011", description: "Amber ale", packageId: packages[5].id },
    { name: "Voodoo Ranger IPA", sku: "NB-VR-12PK", price: "17.99", upc: "717941100028", description: "American IPA", packageId: packages[6].id },
    { name: "Voodoo Ranger Juice Force", sku: "NB-VRJF-6PK", price: "12.49", upc: "717941100035", description: "Hazy imperial IPA", packageId: packages[5].id },
    // Founders (packages 7-8)
    { name: "All Day IPA", sku: "FND-ADI-15PK", price: "18.99", upc: "642309100011", description: "Session IPA", packageId: packages[8].id },
    { name: "Dirty Bastard", sku: "FND-DB-4PK", price: "13.49", upc: "642309100028", description: "Scotch style ale", packageId: packages[7].id },
    { name: "Centennial IPA", sku: "FND-CEN-6PK", price: "11.99", upc: "642309100035", description: "West coast IPA", packageId: packages[7].id },
    // Stone (packages 9-10)
    { name: "IPA", sku: "STN-IPA-6PK", price: "11.99", upc: "812345600011", description: "Stone IPA", packageId: packages[9].id },
    { name: "Delicious IPA", sku: "STN-DEL-12PK", price: "19.99", upc: "812345600028", description: "Unfiltered IPA", packageId: packages[10].id },
  ];

  const items = await db
    .insert(schema.items)
    .values(itemsData.map((i) => ({ ...i, accountId: account.id })))
    .returning();

  // Create retail customers (doors)
  const customersData = [
    { name: "Joe's Package Store", chain: null, address: "123 Main Street", city: "Springfield", state: "MA", zip: "01101", externalId: "CUST-001" },
    { name: "Circle K #4521", chain: "Circle K", address: "456 Oak Avenue", city: "Worcester", state: "MA", zip: "01602", externalId: "CK-4521" },
    { name: "Quick Stop Liquors", chain: null, address: "789 Elm Street", city: "Boston", state: "MA", zip: "02101", externalId: "CUST-003" },
    { name: "7-Eleven #8832", chain: "7-Eleven", address: "321 Pine Road", city: "Cambridge", state: "MA", zip: "02139", externalId: "7E-8832" },
    { name: "Corner Convenience", chain: null, address: "555 Market Street", city: "Somerville", state: "MA", zip: "02143", externalId: "CUST-005" },
    { name: "Hannaford #127", chain: "Hannaford", address: "200 Store Plaza", city: "Brockton", state: "MA", zip: "02301", externalId: "HAN-127" },
  ];

  const customers = await db
    .insert(schema.customers)
    .values(customersData.map((c) => ({ ...c, accountId: account.id })))
    .returning();

  // Create retail prices (door-specific pricing)
  const retailsData = [
    // Joe's Package Store - volume account, lower prices
    { customerId: customers[0].id, itemId: items[0].id, price: "9.99" },
    { customerId: customers[0].id, itemId: items[1].id, price: "16.99" },
    { customerId: customers[0].id, itemId: items[5].id, price: "10.49" },
    { customerId: customers[0].id, itemId: items[8].id, price: "9.49" },
    { customerId: customers[0].id, itemId: items[11].id, price: "15.99" },
    { customerId: customers[0].id, itemId: items[14].id, price: "10.49" },
    // Circle K - chain pricing
    { customerId: customers[1].id, itemId: items[0].id, price: "11.49" },
    { customerId: customers[1].id, itemId: items[2].id, price: "12.49" },
    { customerId: customers[1].id, itemId: items[5].id, price: "11.99" },
    { customerId: customers[1].id, itemId: items[9].id, price: "17.99" },
    // Quick Stop - standard pricing
    { customerId: customers[2].id, itemId: items[0].id, price: "10.99" },
    { customerId: customers[2].id, itemId: items[3].id, price: "19.99" },
    { customerId: customers[2].id, itemId: items[6].id, price: "17.99" },
    { customerId: customers[2].id, itemId: items[12].id, price: "12.99" },
    // 7-Eleven - chain pricing
    { customerId: customers[3].id, itemId: items[1].id, price: "19.99" },
    { customerId: customers[3].id, itemId: items[5].id, price: "12.49" },
    { customerId: customers[3].id, itemId: items[8].id, price: "11.49" },
    // Corner Convenience
    { customerId: customers[4].id, itemId: items[0].id, price: "10.99" },
    { customerId: customers[4].id, itemId: items[4].id, price: "37.99" },
    { customerId: customers[4].id, itemId: items[10].id, price: "11.99" },
    // Hannaford - grocery chain pricing
    { customerId: customers[5].id, itemId: items[0].id, price: "10.49" },
    { customerId: customers[5].id, itemId: items[3].id, price: "18.99" },
    { customerId: customers[5].id, itemId: items[9].id, price: "16.49" },
    { customerId: customers[5].id, itemId: items[15].id, price: "18.49" },
  ];

  await db.insert(schema.retails).values(retailsData.map((r) => ({ ...r, accountId: account.id })));

  // Create projects
  // Project 1: Joe's Weekly Tags (account-linked)
  const [project1] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: customers[0].id,
      name: "Joe's Weekly Tags",
      description: "Shelf tags for Joe's Package Store this week",
    })
    .returning();

  // Add items with quantities
  const project1Items = [
    { projectId: project1.id, itemId: items[0].id, quantity: "3" },
    { projectId: project1.id, itemId: items[1].id, quantity: "2" },
    { projectId: project1.id, itemId: items[5].id, quantity: "2" },
    { projectId: project1.id, itemId: items[8].id, quantity: "1" },
    { projectId: project1.id, itemId: items[11].id, quantity: "2" },
    { projectId: project1.id, itemId: items[14].id, quantity: "1" },
  ];
  await db.insert(schema.projectItems).values(project1Items);

  // Project 2: New Products Catalog (no customer)
  const [project2] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: null,
      name: "New Products Showcase",
      description: "Tags for new product showcase (catalog prices)",
    })
    .returning();

  const project2Items = [
    { projectId: project2.id, itemId: items[4].id, quantity: "2" },
    { projectId: project2.id, itemId: items[7].id, quantity: "2" },
    { projectId: project2.id, itemId: items[10].id, quantity: "2" },
    { projectId: project2.id, itemId: items[13].id, quantity: "2" },
    { projectId: project2.id, itemId: items[15].id, quantity: "2" },
  ];
  await db.insert(schema.projectItems).values(project2Items);

  // Project 3: Circle K Chain Reset
  const [project3] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: customers[1].id,
      name: "Circle K #4521 Reset",
      description: "Monthly cooler reset for Circle K location",
    })
    .returning();

  const project3Items = [
    { projectId: project3.id, itemId: items[0].id, quantity: "4" },
    { projectId: project3.id, itemId: items[2].id, quantity: "3" },
    { projectId: project3.id, itemId: items[5].id, quantity: "2" },
    { projectId: project3.id, itemId: items[9].id, quantity: "2" },
  ];
  await db.insert(schema.projectItems).values(project3Items);

  return {
    tenantName: "Valley Beverage Distributors",
    email: "beer@demo.platen.app",
    password,
    accountId: account.id,
    stats: {
      brands: brands.length,
      packages: packages.length,
      items: items.length,
      customers: customers.length,
      retails: retailsData.length,
      projects: 3,
      projectItems: project1Items.length + project2Items.length + project3Items.length,
    },
  };
}
