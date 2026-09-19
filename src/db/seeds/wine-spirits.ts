/**
 * Wine & Spirits Distributor Tenant Seed
 * 
 * Premium Spirits Co - a wine and spirits distributor serving liquor stores and bars.
 * 
 * Why this tenant:
 * - Stresses the "press metaphor": premium goods need quality, professional tags
 * - Demonstrates another distributor use case (wine/spirits vs beer)
 * - Higher price points = more importance on accurate pricing
 * - Mix of retail and on-premise accounts (bars/restaurants)
 * - Complex pack configurations (750ml, 1L, 1.75L)
 * 
 * Features demonstrated:
 * - Premium catalog with detailed descriptions
 * - Mix of independent stores and restaurant/bar accounts
 * - Account-specific pricing tiers
 * - Multiple projects with quantities
 */

import { hash } from "bcryptjs";
import * as schema from "../schema";
import type { SeedContext, TenantSeedResult } from "./types";

export async function seedWineSpirits(ctx: SeedContext): Promise<TenantSeedResult> {
  const { db } = ctx;
  const password = "demo123";
  const passwordHash = await hash(password, 12);

  // Create account
  const [account] = await db
    .insert(schema.accounts)
    .values({ name: "Premium Spirits Co" })
    .returning();

  // Create owner user
  await db.insert(schema.users).values({
    accountId: account.id,
    email: "spirits@demo.platen.app",
    passwordHash,
    name: "James Thornton",
    isOwner: true,
  });

  // Create brands (mix of wine and spirits)
  const brandData = [
    { name: "Maker's Mark", description: "Kentucky straight bourbon whisky", manufacturerName: "Beam Suntory" },
    { name: "Tito's", description: "Handmade vodka", manufacturerName: "Fifth Generation Inc" },
    { name: "Hendrick's", description: "Scottish gin", manufacturerName: "William Grant & Sons" },
    { name: "Don Julio", description: "Premium tequila", manufacturerName: "Diageo" },
    { name: "Kendall-Jackson", description: "California wines", manufacturerName: "Jackson Family Wines" },
    { name: "Josh Cellars", description: "California wines", manufacturerName: "Joseph Carr" },
  ];

  const brands = await db
    .insert(schema.brands)
    .values(brandData.map((b) => ({ ...b, accountId: account.id })))
    .returning();

  // Create packages
  const packagesData = [
    // Maker's Mark
    { brandId: brands[0].id, name: "750ml", size: "750", unit: "ml", description: "Standard bottle" },
    { brandId: brands[0].id, name: "1L", size: "1", unit: "L", description: "Liter bottle" },
    { brandId: brands[0].id, name: "1.75L", size: "1.75", unit: "L", description: "Handle" },
    // Tito's
    { brandId: brands[1].id, name: "750ml", size: "750", unit: "ml", description: "Standard bottle" },
    { brandId: brands[1].id, name: "1L", size: "1", unit: "L", description: "Liter bottle" },
    { brandId: brands[1].id, name: "1.75L", size: "1.75", unit: "L", description: "Handle" },
    // Hendrick's
    { brandId: brands[2].id, name: "750ml", size: "750", unit: "ml", description: "Standard bottle" },
    { brandId: brands[2].id, name: "1L", size: "1", unit: "L", description: "Liter bottle" },
    // Don Julio
    { brandId: brands[3].id, name: "750ml", size: "750", unit: "ml", description: "Standard bottle" },
    { brandId: brands[3].id, name: "375ml", size: "375", unit: "ml", description: "Half bottle" },
    // Kendall-Jackson
    { brandId: brands[4].id, name: "750ml", size: "750", unit: "ml", description: "Standard bottle" },
    { brandId: brands[4].id, name: "1.5L", size: "1.5", unit: "L", description: "Magnum" },
    // Josh Cellars
    { brandId: brands[5].id, name: "750ml", size: "750", unit: "ml", description: "Standard bottle" },
  ];

  const packages = await db
    .insert(schema.packages)
    .values(packagesData.map((p) => ({ ...p, accountId: account.id })))
    .returning();

  // Create items
  const itemsData = [
    // Maker's Mark
    { name: "Original", sku: "MM-OG-750", price: "29.99", upc: "085246000018", description: "Kentucky straight bourbon", packageId: packages[0].id },
    { name: "Original", sku: "MM-OG-1L", price: "39.99", upc: "085246000025", description: "Kentucky straight bourbon", packageId: packages[1].id },
    { name: "Original", sku: "MM-OG-175", price: "54.99", upc: "085246000032", description: "Kentucky straight bourbon", packageId: packages[2].id },
    { name: "46", sku: "MM-46-750", price: "39.99", upc: "085246000049", description: "French oak finish", packageId: packages[0].id },
    // Tito's
    { name: "Handmade Vodka", sku: "TIT-HM-750", price: "22.99", upc: "619947000018", description: "Corn-based vodka", packageId: packages[3].id },
    { name: "Handmade Vodka", sku: "TIT-HM-1L", price: "29.99", upc: "619947000025", description: "Corn-based vodka", packageId: packages[4].id },
    { name: "Handmade Vodka", sku: "TIT-HM-175", price: "34.99", upc: "619947000032", description: "Corn-based vodka", packageId: packages[5].id },
    // Hendrick's
    { name: "Gin", sku: "HEN-GN-750", price: "34.99", upc: "083664000018", description: "Scottish gin with cucumber & rose", packageId: packages[6].id },
    { name: "Gin", sku: "HEN-GN-1L", price: "44.99", upc: "083664000025", description: "Scottish gin with cucumber & rose", packageId: packages[7].id },
    { name: "Neptunia", sku: "HEN-NP-750", price: "39.99", upc: "083664000032", description: "Coastal gin", packageId: packages[6].id },
    // Don Julio
    { name: "Blanco", sku: "DJ-BL-750", price: "49.99", upc: "674545000018", description: "Silver tequila", packageId: packages[8].id },
    { name: "Reposado", sku: "DJ-RP-750", price: "54.99", upc: "674545000025", description: "Aged 8 months", packageId: packages[8].id },
    { name: "Anejo", sku: "DJ-AN-750", price: "59.99", upc: "674545000032", description: "Aged 18 months", packageId: packages[8].id },
    { name: "Blanco", sku: "DJ-BL-375", price: "29.99", upc: "674545000049", description: "Silver tequila", packageId: packages[9].id },
    // Kendall-Jackson
    { name: "Vintner's Reserve Chardonnay", sku: "KJ-VRC-750", price: "14.99", upc: "008713000018", description: "California chardonnay", packageId: packages[10].id },
    { name: "Vintner's Reserve Cabernet", sku: "KJ-VRS-750", price: "16.99", upc: "008713000025", description: "California cabernet", packageId: packages[10].id },
    { name: "Grand Reserve Cabernet", sku: "KJ-GRC-750", price: "24.99", upc: "008713000032", description: "Premium cabernet", packageId: packages[10].id },
    { name: "Vintner's Reserve Chardonnay", sku: "KJ-VRC-15", price: "24.99", upc: "008713000049", description: "California chardonnay", packageId: packages[11].id },
    // Josh Cellars
    { name: "Cabernet Sauvignon", sku: "JC-CS-750", price: "14.99", upc: "085000000018", description: "California cabernet", packageId: packages[12].id },
    { name: "Chardonnay", sku: "JC-CH-750", price: "12.99", upc: "085000000025", description: "California chardonnay", packageId: packages[12].id },
    { name: "Pinot Noir", sku: "JC-PN-750", price: "14.99", upc: "085000000032", description: "California pinot noir", packageId: packages[12].id },
    { name: "Prosecco", sku: "JC-PR-750", price: "13.99", upc: "085000000049", description: "Italian sparkling", packageId: packages[12].id },
  ];

  const items = await db
    .insert(schema.items)
    .values(itemsData.map((i) => ({ ...i, accountId: account.id })))
    .returning();

  // Create customers (mix of retail stores and on-premise)
  const customersData = [
    { name: "Downtown Liquors", chain: null, address: "100 First Street", city: "Minneapolis", state: "MN", zip: "55401", externalId: "DL-001" },
    { name: "Total Wine #312", chain: "Total Wine", address: "5400 France Ave", city: "Edina", state: "MN", zip: "55410", externalId: "TW-312" },
    { name: "The Whiskey Bar", chain: null, address: "250 Hennepin Ave", city: "Minneapolis", state: "MN", zip: "55403", externalId: "WB-001" },
    { name: "Vintage Wine & Spirits", chain: null, address: "1800 Grand Ave", city: "St Paul", state: "MN", zip: "55105", externalId: "VWS-001" },
    { name: "The Capital Grille", chain: "The Capital Grille", address: "801 Hennepin Ave", city: "Minneapolis", state: "MN", zip: "55402", externalId: "CG-MSP" },
  ];

  const customers = await db
    .insert(schema.customers)
    .values(customersData.map((c) => ({ ...c, accountId: account.id })))
    .returning();

  // Create retail prices
  const retailsData = [
    // Downtown Liquors - standard retail
    { customerId: customers[0].id, itemId: items[0].id, price: "27.99" },
    { customerId: customers[0].id, itemId: items[4].id, price: "20.99" },
    { customerId: customers[0].id, itemId: items[7].id, price: "32.99" },
    { customerId: customers[0].id, itemId: items[10].id, price: "47.99" },
    { customerId: customers[0].id, itemId: items[14].id, price: "13.99" },
    // Total Wine - volume pricing
    { customerId: customers[1].id, itemId: items[0].id, price: "24.99" },
    { customerId: customers[1].id, itemId: items[2].id, price: "49.99" },
    { customerId: customers[1].id, itemId: items[4].id, price: "19.99" },
    { customerId: customers[1].id, itemId: items[6].id, price: "29.99" },
    { customerId: customers[1].id, itemId: items[7].id, price: "29.99" },
    { customerId: customers[1].id, itemId: items[14].id, price: "12.99" },
    { customerId: customers[1].id, itemId: items[18].id, price: "12.99" },
    // The Whiskey Bar - on-premise pricing
    { customerId: customers[2].id, itemId: items[0].id, price: "25.99" },
    { customerId: customers[2].id, itemId: items[3].id, price: "36.99" },
    { customerId: customers[2].id, itemId: items[7].id, price: "31.99" },
    { customerId: customers[2].id, itemId: items[10].id, price: "45.99" },
    { customerId: customers[2].id, itemId: items[11].id, price: "49.99" },
    // Vintage Wine - wine focus
    { customerId: customers[3].id, itemId: items[14].id, price: "13.49" },
    { customerId: customers[3].id, itemId: items[15].id, price: "15.49" },
    { customerId: customers[3].id, itemId: items[16].id, price: "22.99" },
    { customerId: customers[3].id, itemId: items[18].id, price: "13.49" },
    { customerId: customers[3].id, itemId: items[19].id, price: "11.99" },
    { customerId: customers[3].id, itemId: items[20].id, price: "13.49" },
    // Capital Grille - restaurant pricing
    { customerId: customers[4].id, itemId: items[10].id, price: "44.99" },
    { customerId: customers[4].id, itemId: items[12].id, price: "54.99" },
    { customerId: customers[4].id, itemId: items[15].id, price: "14.99" },
    { customerId: customers[4].id, itemId: items[16].id, price: "21.99" },
  ];

  await db.insert(schema.retails).values(retailsData.map((r) => ({ ...r, accountId: account.id })));

  // Create projects
  // Project 1: Downtown Liquors shelf tags
  const [project1] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: customers[0].id,
      name: "Downtown Liquors Shelf Tags",
      description: "Monthly shelf tag refresh",
    })
    .returning();

  const project1Items = [
    { projectId: project1.id, itemId: items[0].id, quantity: "2" },
    { projectId: project1.id, itemId: items[4].id, quantity: "3" },
    { projectId: project1.id, itemId: items[7].id, quantity: "2" },
    { projectId: project1.id, itemId: items[10].id, quantity: "2" },
    { projectId: project1.id, itemId: items[14].id, quantity: "2" },
  ];
  await db.insert(schema.projectItems).values(project1Items);

  // Project 2: Total Wine feature display
  const [project2] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: customers[1].id,
      name: "Total Wine Bourbon Feature",
      description: "Bourbon endcap display tags",
    })
    .returning();

  const project2Items = [
    { projectId: project2.id, itemId: items[0].id, quantity: "3" },
    { projectId: project2.id, itemId: items[1].id, quantity: "2" },
    { projectId: project2.id, itemId: items[2].id, quantity: "2" },
    { projectId: project2.id, itemId: items[3].id, quantity: "3" },
  ];
  await db.insert(schema.projectItems).values(project2Items);

  // Project 3: Wine catalog showcase (no customer)
  const [project3] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: null,
      name: "California Wine Showcase",
      description: "Wine catalog tags for trade show",
    })
    .returning();

  const project3Items = [
    { projectId: project3.id, itemId: items[14].id, quantity: "2" },
    { projectId: project3.id, itemId: items[15].id, quantity: "2" },
    { projectId: project3.id, itemId: items[16].id, quantity: "2" },
    { projectId: project3.id, itemId: items[17].id, quantity: "1" },
    { projectId: project3.id, itemId: items[18].id, quantity: "2" },
    { projectId: project3.id, itemId: items[19].id, quantity: "2" },
    { projectId: project3.id, itemId: items[20].id, quantity: "2" },
    { projectId: project3.id, itemId: items[21].id, quantity: "2" },
  ];
  await db.insert(schema.projectItems).values(project3Items);

  // Project 4: Vintage Wine store tags
  const [project4] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: customers[3].id,
      name: "Vintage Wine Shelf Reset",
      description: "Quarterly shelf tag update",
    })
    .returning();

  const project4Items = [
    { projectId: project4.id, itemId: items[14].id, quantity: "2" },
    { projectId: project4.id, itemId: items[15].id, quantity: "2" },
    { projectId: project4.id, itemId: items[16].id, quantity: "1" },
    { projectId: project4.id, itemId: items[18].id, quantity: "2" },
    { projectId: project4.id, itemId: items[19].id, quantity: "2" },
    { projectId: project4.id, itemId: items[20].id, quantity: "2" },
  ];
  await db.insert(schema.projectItems).values(project4Items);

  return {
    tenantName: "Premium Spirits Co",
    email: "spirits@demo.platen.app",
    password,
    accountId: account.id,
    stats: {
      brands: brands.length,
      packages: packages.length,
      items: items.length,
      customers: customers.length,
      retails: retailsData.length,
      projects: 4,
      projectItems: project1Items.length + project2Items.length + project3Items.length + project4Items.length,
    },
  };
}
