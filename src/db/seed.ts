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

  // Create sample grocery items
  const groceryItems = [
    {
      name: "Organic Bananas",
      sku: "PROD-001",
      price: "1.49",
      description: "Fresh organic bananas, sold by the pound",
    },
    {
      name: "Whole Milk",
      sku: "PROD-002",
      price: "4.99",
      description: "1 gallon whole milk",
    },
    {
      name: "Sourdough Bread",
      sku: "PROD-003",
      price: "5.99",
      description: "Fresh baked artisan sourdough loaf",
    },
    {
      name: "Free Range Eggs",
      sku: "PROD-004",
      price: "6.49",
      description: "Dozen large free range eggs",
    },
    {
      name: "Organic Avocados",
      sku: "PROD-005",
      price: "2.99",
      description: "Ripe organic Hass avocados",
    },
    {
      name: "Greek Yogurt",
      sku: "PROD-006",
      price: "5.49",
      description: "32 oz plain Greek yogurt",
    },
    {
      name: "Chicken Breast",
      sku: "PROD-007",
      price: "8.99",
      description: "Boneless skinless chicken breast per lb",
    },
    {
      name: "Baby Spinach",
      sku: "PROD-008",
      price: "4.49",
      description: "5 oz container organic baby spinach",
    },
    {
      name: "Cheddar Cheese",
      sku: "PROD-009",
      price: "7.99",
      description: "8 oz sharp cheddar cheese block",
    },
    {
      name: "Orange Juice",
      sku: "PROD-010",
      price: "6.99",
      description: "64 oz fresh squeezed orange juice",
    },
  ];

  const items = await db
    .insert(schema.items)
    .values(groceryItems.map((item) => ({ ...item, accountId: account.id })))
    .returning();

  console.log(`✓ Created ${items.length} items`);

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
