/**
 * Shopify Retailer Tenant Seed
 *
 * Trendy Threads - a Shopify retailer importing their product catalog.
 *
 * Features demonstrated:
 * - Shopify CSV import mapper usage (uses the same parser as the import feature)
 * - Multi-variant products (sizes, colors)
 * - Products from multiple vendors/brands
 * - Ready-to-preview project with quantities
 *
 * This seed uses the Shopify fixture CSV file and the Shopify parser
 * to demonstrate the import flow programmatically.
 */

import { hash } from "bcryptjs";
import * as schema from "../schema";
import type { SeedContext, TenantSeedResult } from "./types";
import { parseShopifyCsv, transformShopifyToPlaten } from "../../lib/shopify-csv";
import * as fs from "fs";
import * as path from "path";

export async function seedShopifyRetailer(ctx: SeedContext): Promise<TenantSeedResult> {
  const { db } = ctx;
  const password = "demo123";
  const passwordHash = await hash(password, 12);

  const [account] = await db
    .insert(schema.accounts)
    .values({ name: "Trendy Threads" })
    .returning();

  await db.insert(schema.users).values({
    accountId: account.id,
    email: "shopify@demo.platen.app",
    passwordHash,
    name: "Alex Rivera",
    isOwner: true,
  });

  const fixturePath = path.join(process.cwd(), "src/fixtures/shopify-export-sample.csv");
  const csvContent = fs.readFileSync(fixturePath, "utf-8");

  const parseResult = parseShopifyCsv(csvContent);
  const transformed = transformShopifyToPlaten(parseResult);

  const brandCache = new Map<string, string>();
  const packageCache = new Map<string, string>();
  const itemCache = new Map<string, string>();

  const createdBrands: string[] = [];
  const createdPackages: string[] = [];
  const createdItems: { id: string; sku: string; name: string }[] = [];

  for (const row of transformed.rows) {
    const brandNameLower = row.brand_name.toLowerCase();
    let brandId = brandCache.get(brandNameLower);

    if (!brandId) {
      const [brand] = await db
        .insert(schema.brands)
        .values({
          accountId: account.id,
          name: row.brand_name,
          description: null,
          manufacturerName: null,
        })
        .returning();
      brandId = brand.id;
      brandCache.set(brandNameLower, brandId);
      createdBrands.push(brand.id);
    }

    const packageKey = `${brandId}|${(row.package_name || "").toLowerCase()}`;
    let packageId = packageCache.get(packageKey);

    if (!packageId) {
      const [pkg] = await db
        .insert(schema.packages)
        .values({
          accountId: account.id,
          brandId,
          name: row.package_name || row.brand_name,
          size: null,
          unit: null,
          description: null,
        })
        .returning();
      packageId = pkg.id;
      packageCache.set(packageKey, packageId);
      createdPackages.push(pkg.id);
    }

    const skuLower = row.item_sku.toLowerCase();
    if (!itemCache.has(skuLower)) {
      const [item] = await db
        .insert(schema.items)
        .values({
          accountId: account.id,
          packageId,
          name: row.item_name,
          sku: row.item_sku,
          skuGenerated: row.item_sku_generated,
          price: row.item_price,
          compareAtPrice: row.item_compare_at_price || null,
          upc: row.item_upc || null,
          description: null,
          externalId: row.item_external_id,
        })
        .returning();
      itemCache.set(skuLower, item.id);
      createdItems.push({ id: item.id, sku: row.item_sku, name: row.item_name });
    }
  }

  const [customer] = await db
    .insert(schema.customers)
    .values({
      accountId: account.id,
      name: "Trendy Threads (Flagship Store)",
      chain: null,
      address: "789 Fashion Ave",
      city: "Brooklyn",
      state: "NY",
      zip: "11201",
      externalId: "TT-001",
    })
    .returning();

  const saleItems = createdItems.filter((item) =>
    ["TCT-S-WHT", "TCT-M-BLK", "PPH-M-NAV", "OHB-12"].includes(item.sku)
  );

  const retailsData = saleItems.map((item) => {
    const originalItem = transformed.rows.find((r) => r.item_sku === item.sku);
    const originalPrice = parseFloat(originalItem?.item_price || "0");
    const salePrice = (originalPrice * 0.85).toFixed(2);
    return { customerId: customer.id, itemId: item.id, price: salePrice };
  });

  if (retailsData.length > 0) {
    await db.insert(schema.retails).values(retailsData.map((r) => ({ ...r, accountId: account.id })));
  }

  const [project1] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: customer.id,
      name: "Summer Sale Tags",
      description: "Seasonal sale tags with 15% off select items",
    })
    .returning();

  const project1Items = saleItems.map((item, idx) => ({
    projectId: project1.id,
    itemId: item.id,
    quantity: String(Math.max(1, 3 - idx)),
  }));
  if (project1Items.length > 0) {
    await db.insert(schema.projectItems).values(project1Items);
  }

  const newArrivals = createdItems.filter((item) =>
    ["SOE-12", "LWB-BRN", "YMP-SGR", "SIMPLE-001"].includes(item.sku)
  );

  const [project2] = await db
    .insert(schema.projects)
    .values({
      accountId: account.id,
      customerId: null,
      name: "New Arrivals Showcase",
      description: "Tags for new products at catalog prices",
    })
    .returning();

  const project2Items = newArrivals.map((item) => ({
    projectId: project2.id,
    itemId: item.id,
    quantity: "2",
  }));
  if (project2Items.length > 0) {
    await db.insert(schema.projectItems).values(project2Items);
  }

  return {
    tenantName: "Trendy Threads",
    email: "shopify@demo.platen.app",
    password,
    accountId: account.id,
    stats: {
      brands: createdBrands.length,
      packages: createdPackages.length,
      items: createdItems.length,
      customers: 1,
      retails: retailsData.length,
      projects: 2,
      projectItems: project1Items.length + project2Items.length,
    },
  };
}
