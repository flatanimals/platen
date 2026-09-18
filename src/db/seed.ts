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

  // Create demo account
  const [account] = await db
    .insert(schema.accounts)
    .values({
      name: "Demo Grocery Store",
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

  // Create brands
  const brandData = [
    {
      name: "Organic Valley",
      description: "Premium organic dairy products",
      manufacturerName: "Organic Valley Cooperative",
    },
    {
      name: "Nature's Best",
      description: "Fresh produce and natural foods",
      manufacturerName: "Nature's Best Foods Inc.",
    },
    {
      name: "Artisan Bakery",
      description: "Hand-crafted baked goods",
      manufacturerName: null,
    },
  ];

  const brands = await db
    .insert(schema.brands)
    .values(brandData.map((brand) => ({ ...brand, accountId: account.id })))
    .returning();

  console.log(`✓ Created ${brands.length} brands`);

  // Create packages for each brand
  const packagesData = [
    // Organic Valley packages
    {
      brandId: brands[0].id,
      name: "Gallon",
      size: "1",
      unit: "gal",
      description: "1 gallon container",
    },
    {
      brandId: brands[0].id,
      name: "Half Gallon",
      size: "0.5",
      unit: "gal",
      description: "Half gallon container",
    },
    {
      brandId: brands[0].id,
      name: "Dozen Eggs",
      size: "12",
      unit: "ct",
      description: "Carton of 12 eggs",
    },
    // Nature's Best packages
    {
      brandId: brands[1].id,
      name: "Bunch",
      size: "1",
      unit: "bunch",
      description: "Fresh produce bunch",
    },
    {
      brandId: brands[1].id,
      name: "5oz Container",
      size: "5",
      unit: "oz",
      description: "Small container",
    },
    {
      brandId: brands[1].id,
      name: "Per Pound",
      size: "1",
      unit: "lb",
      description: "Sold by the pound",
    },
    // Artisan Bakery packages
    {
      brandId: brands[2].id,
      name: "Single Loaf",
      size: "1",
      unit: "loaf",
      description: "Single artisan loaf",
    },
  ];

  const packages = await db
    .insert(schema.packages)
    .values(packagesData.map((pkg) => ({ ...pkg, accountId: account.id })))
    .returning();

  console.log(`✓ Created ${packages.length} packages`);

  // Create sample grocery items linked to packages
  const groceryItems = [
    {
      name: "Organic Whole Milk",
      sku: "PROD-001",
      price: "4.99",
      description: "Fresh organic whole milk",
      packageId: packages[0].id, // Gallon
    },
    {
      name: "Organic 2% Milk",
      sku: "PROD-002",
      price: "3.49",
      description: "Fresh organic 2% milk",
      packageId: packages[1].id, // Half Gallon
    },
    {
      name: "Free Range Eggs",
      sku: "PROD-003",
      price: "6.49",
      description: "Dozen large free range eggs",
      packageId: packages[2].id, // Dozen Eggs
    },
    {
      name: "Organic Bananas",
      sku: "PROD-004",
      price: "1.49",
      description: "Fresh organic bananas",
      packageId: packages[3].id, // Bunch
    },
    {
      name: "Baby Spinach",
      sku: "PROD-005",
      price: "4.49",
      description: "Organic baby spinach",
      packageId: packages[4].id, // 5oz Container
    },
    {
      name: "Chicken Breast",
      sku: "PROD-006",
      price: "8.99",
      description: "Boneless skinless chicken breast",
      packageId: packages[5].id, // Per Pound
    },
    {
      name: "Sourdough Bread",
      sku: "PROD-007",
      price: "5.99",
      description: "Fresh baked artisan sourdough loaf",
      packageId: packages[6].id, // Single Loaf
    },
    // Items without packages (legacy/unassigned)
    {
      name: "Greek Yogurt",
      sku: "PROD-008",
      price: "5.49",
      description: "32 oz plain Greek yogurt",
      packageId: null,
    },
    {
      name: "Cheddar Cheese",
      sku: "PROD-009",
      price: "7.99",
      description: "8 oz sharp cheddar cheese block",
      packageId: null,
    },
    {
      name: "Orange Juice",
      sku: "PROD-010",
      price: "6.99",
      description: "64 oz fresh squeezed orange juice",
      packageId: null,
    },
  ];

  const items = await db
    .insert(schema.items)
    .values(groceryItems.map((item) => ({ ...item, accountId: account.id })))
    .returning();

  console.log(`✓ Created ${items.length} items (${items.filter(i => i.packageId).length} with packages)`);

  // Create a sample project
  const [project] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      name: "Weekly Sale Tags",
      description: "Featured items for this week's sale",
    })
    .returning();

  console.log("✓ Created project:", project.name);

  // Add some items to the project
  const saleItems = items.slice(0, 5);
  await db.insert(schema.projectItems).values(
    saleItems.map((item) => ({
      projectId: project.id,
      itemId: item.id,
    }))
  );

  console.log(`✓ Added ${saleItems.length} items to project`);

  console.log("\n✅ Seed completed successfully!");
  console.log("\n📋 Demo credentials:");
  console.log("   Email: demo@example.com");
  console.log("   Password: demo123");

  await client.end();
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
