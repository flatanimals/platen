/**
 * Grocery Store Tenant Seed
 * 
 * Fresh Valley Market - a grocery store with produce, dairy, and deli items.
 * 
 * Features demonstrated:
 * - Grocery-style catalog (produce, dairy, bakery, deli)
 * - Multiple departments as "brands"
 * - Simple project for weekly ad tags
 * - Varied package sizes typical of grocery
 */

import { hash } from "bcryptjs";
import * as schema from "../schema";
import type { SeedContext, TenantSeedResult } from "./types";

export async function seedGrocery(ctx: SeedContext): Promise<TenantSeedResult> {
  const { db } = ctx;
  const password = "demo123";
  const passwordHash = await hash(password, 12);

  // Create account
  const [account] = await db
    .insert(schema.accounts)
    .values({ name: "Fresh Valley Market" })
    .returning();

  // Create owner user
  await db.insert(schema.users).values({
    accountId: account.id,
    email: "grocery@demo.platen.app",
    passwordHash,
    name: "Linda Patel",
    isOwner: true,
  });

  // Create department brands
  const brandData = [
    { name: "Fresh Produce", description: "Fruits and vegetables", manufacturerName: "Fresh Valley Farms" },
    { name: "Valley Dairy", description: "Milk, cheese, and eggs", manufacturerName: "Fresh Valley Market" },
    { name: "Artisan Bakery", description: "Fresh baked goods", manufacturerName: "Fresh Valley Market" },
    { name: "Deli Counter", description: "Prepared foods and meats", manufacturerName: "Fresh Valley Market" },
    { name: "Organic Choice", description: "Certified organic products", manufacturerName: "Organic Valley Co-op" },
  ];

  const brands = await db
    .insert(schema.brands)
    .values(brandData.map((b) => ({ ...b, accountId: account.id })))
    .returning();

  // Create packages
  const packagesData = [
    // Produce
    { brandId: brands[0].id, name: "Per Pound", size: "1", unit: "lb", description: "Sold by weight" },
    { brandId: brands[0].id, name: "Each", size: "1", unit: "ea", description: "Sold individually" },
    { brandId: brands[0].id, name: "Bunch", size: "1", unit: "bunch", description: "Sold by bunch" },
    // Dairy
    { brandId: brands[1].id, name: "Gallon", size: "1", unit: "gal", description: "Full gallon" },
    { brandId: brands[1].id, name: "Half Gallon", size: "0.5", unit: "gal", description: "Half gallon" },
    { brandId: brands[1].id, name: "Dozen", size: "12", unit: "ct", description: "12 count" },
    { brandId: brands[1].id, name: "8oz Block", size: "8", unit: "oz", description: "Cheese block" },
    // Bakery
    { brandId: brands[2].id, name: "Loaf", size: "1", unit: "loaf", description: "Full loaf" },
    { brandId: brands[2].id, name: "6-Pack", size: "6", unit: "ct", description: "6 count" },
    { brandId: brands[2].id, name: "Dozen", size: "12", unit: "ct", description: "12 count" },
    // Deli
    { brandId: brands[3].id, name: "Per Pound", size: "1", unit: "lb", description: "Sold by weight" },
    { brandId: brands[3].id, name: "Per Container", size: "1", unit: "ct", description: "Prepared container" },
    // Organic
    { brandId: brands[4].id, name: "Per Pound", size: "1", unit: "lb", description: "Sold by weight" },
    { brandId: brands[4].id, name: "Pint", size: "1", unit: "pt", description: "Pint container" },
  ];

  const packages = await db
    .insert(schema.packages)
    .values(packagesData.map((p) => ({ ...p, accountId: account.id })))
    .returning();

  // Create items
  const itemsData = [
    // Produce
    { name: "Gala Apples", sku: "PRD-GA-LB", price: "1.99", upc: "000000004135", description: "Sweet and crisp", packageId: packages[0].id },
    { name: "Bananas", sku: "PRD-BN-LB", price: "0.59", upc: "000000004011", description: "Ripe and ready", packageId: packages[0].id },
    { name: "Avocados", sku: "PRD-AV-EA", price: "1.49", upc: "000000004046", description: "Hass avocados", packageId: packages[1].id },
    { name: "Romaine Lettuce", sku: "PRD-RL-EA", price: "2.49", upc: "000000004640", description: "Hearts", packageId: packages[1].id },
    { name: "Green Onions", sku: "PRD-GO-BN", price: "0.99", upc: "000000004068", description: "Fresh bunch", packageId: packages[2].id },
    // Dairy
    { name: "Whole Milk", sku: "DRY-WM-GL", price: "4.49", upc: "041190500011", description: "Vitamin D", packageId: packages[3].id },
    { name: "2% Milk", sku: "DRY-2M-HG", price: "2.99", upc: "041190500028", description: "Reduced fat", packageId: packages[4].id },
    { name: "Large Eggs", sku: "DRY-LE-DZ", price: "3.99", upc: "041190500035", description: "Grade A", packageId: packages[5].id },
    { name: "Sharp Cheddar", sku: "DRY-SC-8", price: "4.99", upc: "041190500042", description: "Aged cheddar", packageId: packages[6].id },
    { name: "Swiss Cheese", sku: "DRY-SW-8", price: "5.49", upc: "041190500059", description: "Imported", packageId: packages[6].id },
    // Bakery
    { name: "Sourdough Bread", sku: "BKY-SD-LF", price: "4.99", upc: "088267000018", description: "Fresh baked", packageId: packages[7].id },
    { name: "Croissants", sku: "BKY-CR-6", price: "5.99", upc: "088267000025", description: "Butter croissants", packageId: packages[8].id },
    { name: "Bagels", sku: "BKY-BG-6", price: "4.49", upc: "088267000032", description: "Assorted", packageId: packages[8].id },
    { name: "Dinner Rolls", sku: "BKY-DR-12", price: "3.99", upc: "088267000049", description: "Soft rolls", packageId: packages[9].id },
    // Deli
    { name: "Roast Turkey", sku: "DEL-RT-LB", price: "9.99", upc: "021256000018", description: "Sliced fresh", packageId: packages[10].id },
    { name: "Black Forest Ham", sku: "DEL-BH-LB", price: "8.99", upc: "021256000025", description: "Smoked", packageId: packages[10].id },
    { name: "Chicken Salad", sku: "DEL-CS-CT", price: "6.99", upc: "021256000032", description: "Homestyle", packageId: packages[11].id },
    { name: "Cole Slaw", sku: "DEL-CL-CT", price: "4.99", upc: "021256000049", description: "Creamy", packageId: packages[11].id },
    // Organic
    { name: "Organic Spinach", sku: "ORG-SP-LB", price: "5.99", upc: "033383000018", description: "Baby spinach", packageId: packages[12].id },
    { name: "Organic Strawberries", sku: "ORG-ST-PT", price: "5.99", upc: "033383000025", description: "Fresh picked", packageId: packages[13].id },
  ];

  const items = await db
    .insert(schema.items)
    .values(itemsData.map((i) => ({ ...i, accountId: account.id })))
    .returning();

  // Create customer (self-as-store)
  const [customer] = await db
    .insert(schema.customers)
    .values({
      accountId: account.id,
      name: "Fresh Valley Market",
      chain: null,
      address: "2500 Valley Road",
      city: "Eden Prairie",
      state: "MN",
      zip: "55344",
      externalId: "FVM-001",
    })
    .returning();

  // Weekly ad project
  const [project1] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: customer.id,
      name: "Weekly Ad Tags",
      description: "This week's advertised specials",
    })
    .returning();

  const project1Items = [
    { projectId: project1.id, itemId: items[0].id, quantity: "3" },
    { projectId: project1.id, itemId: items[1].id, quantity: "2" },
    { projectId: project1.id, itemId: items[5].id, quantity: "2" },
    { projectId: project1.id, itemId: items[7].id, quantity: "2" },
    { projectId: project1.id, itemId: items[10].id, quantity: "1" },
    { projectId: project1.id, itemId: items[14].id, quantity: "1" },
  ];
  await db.insert(schema.projectItems).values(project1Items);

  // Seasonal produce project
  const [project2] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: null,
      name: "Summer Produce Feature",
      description: "Seasonal produce display tags",
    })
    .returning();

  const project2Items = [
    { projectId: project2.id, itemId: items[0].id, quantity: "2" },
    { projectId: project2.id, itemId: items[2].id, quantity: "2" },
    { projectId: project2.id, itemId: items[3].id, quantity: "1" },
    { projectId: project2.id, itemId: items[18].id, quantity: "2" },
    { projectId: project2.id, itemId: items[19].id, quantity: "2" },
  ];
  await db.insert(schema.projectItems).values(project2Items);

  // Deli specials project
  const [project3] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: customer.id,
      name: "Deli Counter Specials",
      description: "Featured deli items",
    })
    .returning();

  const project3Items = [
    { projectId: project3.id, itemId: items[14].id, quantity: "2" },
    { projectId: project3.id, itemId: items[15].id, quantity: "2" },
    { projectId: project3.id, itemId: items[16].id, quantity: "1" },
    { projectId: project3.id, itemId: items[17].id, quantity: "1" },
  ];
  await db.insert(schema.projectItems).values(project3Items);

  return {
    tenantName: "Fresh Valley Market",
    email: "grocery@demo.platen.app",
    password,
    accountId: account.id,
    stats: {
      brands: brands.length,
      packages: packages.length,
      items: items.length,
      customers: 1,
      retails: 0,
      projects: 3,
      projectItems: project1Items.length + project2Items.length + project3Items.length,
    },
  };
}
