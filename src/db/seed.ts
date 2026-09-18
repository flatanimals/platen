import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { hash } from "bcryptjs";
import * as schema from "./schema";

const connectionString = process.env.DATABASE_URL!;

if (!connectionString) {
  console.error("DATABASE_URL environment variable is required");
  process.exit(1);
}

const client = postgres(connectionString);
const db = drizzle(client, { schema });

async function seed() {
  console.log("🌱 Starting seed...");

  // Create demo account (beer distributor)
  const [account] = await db
    .insert(schema.accounts)
    .values({
      name: "Valley Beverage Distributors",
    })
    .returning();

  console.log("✓ Created account:", account.name);

  // Create demo user
  const passwordHash = await hash("demo123", 12);
  const [user] = await db
    .insert(schema.users)
    .values({
      accountId: account.id,
      email: "demo@example.com",
      passwordHash,
      name: "Demo User",
      isOwner: true,
    })
    .returning();

  console.log("✓ Created user:", user.email);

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
  ];

  const brands = await db
    .insert(schema.brands)
    .values(brandData.map((brand) => ({ ...brand, accountId: account.id })))
    .returning();

  console.log(`✓ Created ${brands.length} brands`);

  // Create packages for each brand (beer pack configurations)
  const packagesData = [
    // Sierra Nevada packages
    {
      brandId: brands[0].id,
      name: "6-Pack Bottles",
      size: "6",
      unit: "pk",
      description: "6 x 12oz bottles",
    },
    {
      brandId: brands[0].id,
      name: "12-Pack Cans",
      size: "12",
      unit: "pk",
      description: "12 x 12oz cans",
    },
    {
      brandId: brands[0].id,
      name: "24-Pack Case",
      size: "24",
      unit: "cs",
      description: "24 x 12oz cans",
    },
    // Lagunitas packages
    {
      brandId: brands[1].id,
      name: "6-Pack Bottles",
      size: "6",
      unit: "pk",
      description: "6 x 12oz bottles",
    },
    {
      brandId: brands[1].id,
      name: "12-Pack Cans",
      size: "12",
      unit: "pk",
      description: "12 x 12oz cans",
    },
    // New Belgium packages
    {
      brandId: brands[2].id,
      name: "6-Pack Cans",
      size: "6",
      unit: "pk",
      description: "6 x 12oz cans",
    },
    {
      brandId: brands[2].id,
      name: "12-Pack Bottles",
      size: "12",
      unit: "pk",
      description: "12 x 12oz bottles",
    },
    // Founders packages
    {
      brandId: brands[3].id,
      name: "4-Pack Bottles",
      size: "4",
      unit: "pk",
      description: "4 x 12oz bottles",
    },
    {
      brandId: brands[3].id,
      name: "15-Pack Cans",
      size: "15",
      unit: "pk",
      description: "15 x 12oz cans",
    },
  ];

  const packages = await db
    .insert(schema.packages)
    .values(packagesData.map((pkg) => ({ ...pkg, accountId: account.id })))
    .returning();

  console.log(`✓ Created ${packages.length} packages`);

  // Create beer items linked to packages with realistic prices
  const beerItems = [
    // Sierra Nevada
    {
      name: "Pale Ale",
      sku: "SN-PA-6PK",
      price: "11.99",
      upc: "075490001021",
      description: "Classic pale ale",
      packageId: packages[0].id,
    },
    {
      name: "Pale Ale",
      sku: "SN-PA-12PK",
      price: "19.99",
      upc: "075490001038",
      description: "Classic pale ale",
      packageId: packages[1].id,
    },
    {
      name: "Torpedo Extra IPA",
      sku: "SN-TOR-6PK",
      price: "12.49",
      upc: "075490001045",
      description: "Extra IPA",
      packageId: packages[0].id,
    },
    {
      name: "Hazy Little Thing",
      sku: "SN-HLT-12PK",
      price: "21.99",
      upc: "075490001052",
      description: "Hazy IPA",
      packageId: packages[1].id,
    },
    // Lagunitas
    {
      name: "IPA",
      sku: "LAG-IPA-6PK",
      price: "12.99",
      upc: "066425300018",
      description: "India Pale Ale",
      packageId: packages[3].id,
    },
    {
      name: "Little Sumpin' Sumpin'",
      sku: "LAG-LS-12PK",
      price: "18.99",
      upc: "066425300025",
      description: "Wheat ale with hops",
      packageId: packages[4].id,
    },
    // New Belgium
    {
      name: "Fat Tire Amber",
      sku: "NB-FT-6PK",
      price: "10.99",
      upc: "717941100011",
      description: "Amber ale",
      packageId: packages[5].id,
    },
    {
      name: "Voodoo Ranger IPA",
      sku: "NB-VR-12PK",
      price: "17.99",
      upc: "717941100028",
      description: "American IPA",
      packageId: packages[6].id,
    },
    // Founders
    {
      name: "All Day IPA Session",
      sku: "FND-ADI-15PK",
      price: "18.99",
      upc: "642309100011",
      description: "Session IPA",
      packageId: packages[8].id,
    },
    {
      name: "Dirty Bastard",
      sku: "FND-DB-4PK",
      price: "13.49",
      upc: "642309100028",
      description: "Scotch style ale",
      packageId: packages[7].id,
    },
  ];

  const items = await db
    .insert(schema.items)
    .values(beerItems.map((item) => ({ ...item, accountId: account.id })))
    .returning();

  console.log(`✓ Created ${items.length} items`);

  // Create retail customers (doors)
  const customersData = [
    {
      name: "Joe's Package Store",
      chain: null,
      address: "123 Main Street",
      city: "Springfield",
      state: "MA",
      zip: "01101",
      externalId: "CUST-001",
    },
    {
      name: "Circle K #4521",
      chain: "Circle K",
      address: "456 Oak Avenue",
      city: "Worcester",
      state: "MA",
      zip: "01602",
      externalId: "CK-4521",
    },
    {
      name: "Quick Stop Liquors",
      chain: null,
      address: "789 Elm Street",
      city: "Boston",
      state: "MA",
      zip: "02101",
      externalId: "CUST-003",
    },
    {
      name: "7-Eleven #8832",
      chain: "7-Eleven",
      address: "321 Pine Road",
      city: "Cambridge",
      state: "MA",
      zip: "02139",
      externalId: "7E-8832",
    },
    {
      name: "Corner Convenience",
      chain: null,
      address: "555 Market Street",
      city: "Somerville",
      state: "MA",
      zip: "02143",
      externalId: "CUST-005",
    },
  ];

  const customers = await db
    .insert(schema.customers)
    .values(customersData.map((c) => ({ ...c, accountId: account.id })))
    .returning();

  console.log(`✓ Created ${customers.length} customers`);

  // Create retail prices (door-specific pricing)
  const retailsData = [
    // Joe's Package Store - lower prices (volume account)
    { customerId: customers[0].id, itemId: items[0].id, price: "9.99" },
    { customerId: customers[0].id, itemId: items[1].id, price: "16.99" },
    { customerId: customers[0].id, itemId: items[4].id, price: "10.49" },
    { customerId: customers[0].id, itemId: items[6].id, price: "9.49" },
    { customerId: customers[0].id, itemId: items[8].id, price: "15.99" },
    // Circle K - chain pricing
    { customerId: customers[1].id, itemId: items[0].id, price: "11.49" },
    { customerId: customers[1].id, itemId: items[2].id, price: "12.49" },
    { customerId: customers[1].id, itemId: items[4].id, price: "11.99" },
    { customerId: customers[1].id, itemId: items[7].id, price: "17.99" },
    // Quick Stop - standard pricing
    { customerId: customers[2].id, itemId: items[0].id, price: "10.99" },
    { customerId: customers[2].id, itemId: items[3].id, price: "19.99" },
    { customerId: customers[2].id, itemId: items[5].id, price: "17.99" },
    { customerId: customers[2].id, itemId: items[9].id, price: "12.99" },
    // 7-Eleven - chain pricing
    { customerId: customers[3].id, itemId: items[1].id, price: "19.99" },
    { customerId: customers[3].id, itemId: items[4].id, price: "12.49" },
    { customerId: customers[3].id, itemId: items[6].id, price: "11.49" },
  ];

  await db
    .insert(schema.retails)
    .values(retailsData.map((r) => ({ ...r, accountId: account.id })));

  console.log(`✓ Created ${retailsData.length} retail prices`);

  // Create a sample project linked to a customer
  const [project] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: customers[0].id, // Joe's Package Store
      name: "Joe's Weekly Tags",
      description: "Shelf tags for Joe's Package Store this week",
    })
    .returning();

  console.log("✓ Created project:", project.name);

  // Add some items to the project
  const projectItemIds = [items[0].id, items[1].id, items[4].id, items[6].id, items[8].id];
  await db.insert(schema.projectItems).values(
    projectItemIds.map((itemId) => ({
      projectId: project.id,
      itemId,
    }))
  );

  console.log(`✓ Added ${projectItemIds.length} items to project`);

  // Create another project without customer (catalog prices)
  const [project2] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: null,
      name: "New Products Catalog",
      description: "Tags for new product showcase (catalog prices)",
    })
    .returning();

  await db.insert(schema.projectItems).values(
    items.slice(0, 3).map((item) => ({
      projectId: project2.id,
      itemId: item.id,
    }))
  );

  console.log("✓ Created project:", project2.name);

  console.log("\n✅ Seed completed successfully!");
  console.log("\n📋 Demo credentials:");
  console.log("   Email: demo@example.com");
  console.log("   Password: demo123");
  console.log("\n📦 Demo data includes:");
  console.log(`   - ${brands.length} beer brands`);
  console.log(`   - ${items.length} items with UPCs`);
  console.log(`   - ${customers.length} retail customers (doors)`);
  console.log(`   - ${retailsData.length} customer-specific retail prices`);
  console.log(`   - 2 projects (one linked to customer, one with catalog prices)`);

  await client.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
