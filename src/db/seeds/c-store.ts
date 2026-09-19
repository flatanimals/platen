/**
 * C-Store (Convenience Store) Tenant Seed
 * 
 * Quick Mart - an independent convenience store with a smaller catalog.
 * 
 * Features demonstrated:
 * - Simpler catalog (fewer brands/packages)
 * - Self-as-door model (one "customer" = the store itself)
 * - Weekly tag project with quantities
 * - Mix of beverages and snacks
 */

import { hash } from "bcryptjs";
import * as schema from "../schema";
import type { SeedContext, TenantSeedResult } from "./types";

export async function seedCStore(ctx: SeedContext): Promise<TenantSeedResult> {
  const { db } = ctx;
  const password = "demo123";
  const passwordHash = await hash(password, 12);

  // Create account
  const [account] = await db
    .insert(schema.accounts)
    .values({ name: "Quick Mart" })
    .returning();

  // Create owner user
  await db.insert(schema.users).values({
    accountId: account.id,
    email: "cstore@demo.platen.app",
    passwordHash,
    name: "Sarah Chen",
    isOwner: true,
  });

  // Create brands (mix of beverage and snack)
  const brandData = [
    { name: "Monster Energy", description: "Energy drinks", manufacturerName: "Monster Beverage Corp" },
    { name: "Red Bull", description: "Energy drinks", manufacturerName: "Red Bull GmbH" },
    { name: "Frito-Lay", description: "Snacks and chips", manufacturerName: "PepsiCo" },
    { name: "Hostess", description: "Sweet snacks", manufacturerName: "Hostess Brands" },
    { name: "Coca-Cola", description: "Soft drinks", manufacturerName: "The Coca-Cola Company" },
  ];

  const brands = await db
    .insert(schema.brands)
    .values(brandData.map((b) => ({ ...b, accountId: account.id })))
    .returning();

  // Create packages
  const packagesData = [
    // Monster
    { brandId: brands[0].id, name: "16oz Can", size: "16", unit: "oz", description: "Single can" },
    { brandId: brands[0].id, name: "4-Pack", size: "4", unit: "pk", description: "4 x 16oz cans" },
    // Red Bull
    { brandId: brands[1].id, name: "8.4oz Can", size: "8.4", unit: "oz", description: "Single can" },
    { brandId: brands[1].id, name: "12oz Can", size: "12", unit: "oz", description: "Single can" },
    // Frito-Lay
    { brandId: brands[2].id, name: "Grab Bag", size: "1", unit: "oz", description: "Single serve" },
    { brandId: brands[2].id, name: "Party Size", size: "15.25", unit: "oz", description: "Large bag" },
    // Hostess
    { brandId: brands[3].id, name: "Single", size: "1", unit: "pk", description: "Single package" },
    { brandId: brands[3].id, name: "2-Pack", size: "2", unit: "pk", description: "2 count" },
    // Coca-Cola
    { brandId: brands[4].id, name: "20oz Bottle", size: "20", unit: "oz", description: "Single bottle" },
    { brandId: brands[4].id, name: "2-Liter", size: "2", unit: "L", description: "Family size" },
  ];

  const packages = await db
    .insert(schema.packages)
    .values(packagesData.map((p) => ({ ...p, accountId: account.id })))
    .returning();

  // Create items
  const itemsData = [
    // Monster
    { name: "Original", sku: "MON-OG-16", price: "3.49", upc: "070847000018", description: "Classic green", packageId: packages[0].id },
    { name: "Ultra White", sku: "MON-UW-16", price: "3.49", upc: "070847000025", description: "Zero sugar", packageId: packages[0].id },
    { name: "Pipeline Punch", sku: "MON-PP-4PK", price: "9.99", upc: "070847000032", description: "Fruit punch", packageId: packages[1].id },
    // Red Bull
    { name: "Original", sku: "RB-OG-8", price: "2.99", upc: "061119004018", description: "Classic energy", packageId: packages[2].id },
    { name: "Sugar Free", sku: "RB-SF-12", price: "3.99", upc: "061119004025", description: "Zero sugar", packageId: packages[3].id },
    // Frito-Lay
    { name: "Doritos Nacho", sku: "FL-DN-1", price: "2.29", upc: "028400643818", description: "Nacho cheese", packageId: packages[4].id },
    { name: "Cheetos Crunchy", sku: "FL-CC-1", price: "2.29", upc: "028400643825", description: "Original", packageId: packages[4].id },
    { name: "Lays Classic", sku: "FL-LC-PS", price: "5.99", upc: "028400643832", description: "Party size", packageId: packages[5].id },
    // Hostess
    { name: "Twinkies", sku: "HOS-TW-2", price: "2.49", upc: "888109111018", description: "Golden sponge cake", packageId: packages[7].id },
    { name: "Ding Dongs", sku: "HOS-DD-1", price: "1.89", upc: "888109111025", description: "Chocolate cake", packageId: packages[6].id },
    { name: "HoHos", sku: "HOS-HH-2", price: "2.49", upc: "888109111032", description: "Chocolate roll cake", packageId: packages[7].id },
    // Coca-Cola
    { name: "Coca-Cola Classic", sku: "CC-CL-20", price: "2.49", upc: "049000042566", description: "Original taste", packageId: packages[8].id },
    { name: "Sprite", sku: "CC-SP-20", price: "2.49", upc: "049000042573", description: "Lemon-lime", packageId: packages[8].id },
    { name: "Coca-Cola Classic", sku: "CC-CL-2L", price: "3.49", upc: "049000042580", description: "Family size", packageId: packages[9].id },
  ];

  const items = await db
    .insert(schema.items)
    .values(itemsData.map((i) => ({ ...i, accountId: account.id })))
    .returning();

  // Create one customer (self-as-door)
  const [customer] = await db
    .insert(schema.customers)
    .values({
      accountId: account.id,
      name: "Quick Mart (Main Store)",
      chain: null,
      address: "1450 Highway 7",
      city: "Minnetonka",
      state: "MN",
      zip: "55345",
      externalId: "QM-001",
    })
    .returning();

  // No retail prices needed (single store uses catalog prices)
  // But add a few for demo purposes
  const retailsData = [
    { customerId: customer.id, itemId: items[0].id, price: "2.99" },
    { customerId: customer.id, itemId: items[3].id, price: "2.49" },
    { customerId: customer.id, itemId: items[11].id, price: "1.99" },
  ];
  await db.insert(schema.retails).values(retailsData.map((r) => ({ ...r, accountId: account.id })));

  // Create weekly tags project
  const [project1] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: customer.id,
      name: "Weekly Sale Tags",
      description: "This week's featured items and sale prices",
    })
    .returning();

  const project1Items = [
    { projectId: project1.id, itemId: items[0].id, quantity: "2" },
    { projectId: project1.id, itemId: items[3].id, quantity: "2" },
    { projectId: project1.id, itemId: items[5].id, quantity: "1" },
    { projectId: project1.id, itemId: items[8].id, quantity: "1" },
    { projectId: project1.id, itemId: items[11].id, quantity: "2" },
  ];
  await db.insert(schema.projectItems).values(project1Items);

  // Create new arrivals project (catalog prices)
  const [project2] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: null,
      name: "New Arrivals",
      description: "New products to shelf this month",
    })
    .returning();

  const project2Items = [
    { projectId: project2.id, itemId: items[2].id, quantity: "1" },
    { projectId: project2.id, itemId: items[4].id, quantity: "1" },
    { projectId: project2.id, itemId: items[7].id, quantity: "1" },
    { projectId: project2.id, itemId: items[10].id, quantity: "1" },
    { projectId: project2.id, itemId: items[13].id, quantity: "1" },
  ];
  await db.insert(schema.projectItems).values(project2Items);

  return {
    tenantName: "Quick Mart",
    email: "cstore@demo.platen.app",
    password,
    accountId: account.id,
    stats: {
      brands: brands.length,
      packages: packages.length,
      items: items.length,
      customers: 1,
      retails: retailsData.length,
      projects: 2,
      projectItems: project1Items.length + project2Items.length,
    },
  };
}
