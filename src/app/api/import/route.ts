import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { brands, packages, items } from "@/db/schema";
import { eq, and, ilike } from "drizzle-orm";
import Papa from "papaparse";
import { z } from "zod";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_ROWS = 10000;

const rowSchema = z.object({
  manufacturer_name: z.string().optional().default(""),
  brand_name: z.string().optional().default(""),
  brand_description: z.string().optional().default(""),
  package_name: z.string().optional().default(""),
  package_size: z.string().optional().default(""),
  package_unit: z.string().optional().default(""),
  package_description: z.string().optional().default(""),
  item_name: z.string().optional().default(""),
  item_sku: z.string().optional().default(""),
  item_price: z.string().optional().default(""),
  item_upc: z.string().optional().default(""),
  item_description: z.string().optional().default(""),
  item_external_id: z.string().optional().default(""),
});

type CsvRow = z.infer<typeof rowSchema>;

interface ValidationError {
  row: number;
  field: string;
  message: string;
}

interface ParsedRow {
  rowNumber: number;
  raw: CsvRow;
  hasBrand: boolean;
  hasPackage: boolean;
  hasItem: boolean;
  errors: ValidationError[];
  warnings: string[];
}

interface ImportResult {
  brands: { created: number; updated: number };
  packages: { created: number; updated: number };
  items: { created: number; updated: number };
  errors: ValidationError[];
  totalRows: number;
}

function parseAndValidateRows(csvContent: string): { rows: ParsedRow[]; parseErrors: string[] } {
  const parseResult = Papa.parse<Record<string, string>>(csvContent, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.toLowerCase().trim().replace(/\s+/g, "_"),
  });

  const parseErrors: string[] = [];
  if (parseResult.errors.length > 0) {
    parseResult.errors.forEach((err) => {
      parseErrors.push(`Row ${err.row}: ${err.message}`);
    });
  }

  const rows: ParsedRow[] = [];

  for (let i = 0; i < parseResult.data.length; i++) {
    if (i >= MAX_ROWS) {
      parseErrors.push(`File exceeds maximum of ${MAX_ROWS} rows. Only first ${MAX_ROWS} rows will be processed.`);
      break;
    }

    const rawRow = parseResult.data[i];
    const rowNumber = i + 2; // +2 for 1-indexed and header row

    const parsed = rowSchema.safeParse(rawRow);
    if (!parsed.success) {
      rows.push({
        rowNumber,
        raw: rowSchema.parse({}),
        hasBrand: false,
        hasPackage: false,
        hasItem: false,
        errors: [{ row: rowNumber, field: "row", message: "Invalid row format" }],
        warnings: [],
      });
      continue;
    }

    const row = parsed.data;
    const errors: ValidationError[] = [];
    const warnings: string[] = [];

    const brandName = row.brand_name.trim();
    const packageName = row.package_name.trim();
    const itemSku = row.item_sku.trim();
    const itemName = row.item_name.trim();
    const itemPrice = row.item_price.trim();

    const hasBrand = brandName.length > 0;
    const hasPackage = packageName.length > 0;
    const hasItem = itemSku.length > 0;

    if (hasPackage && !hasBrand) {
      errors.push({
        row: rowNumber,
        field: "package_name",
        message: "Package requires a brand_name",
      });
    }

    if (hasItem) {
      if (!itemName) {
        errors.push({
          row: rowNumber,
          field: "item_name",
          message: "Item name is required when SKU is provided",
        });
      }
      if (!itemPrice) {
        errors.push({
          row: rowNumber,
          field: "item_price",
          message: "Item price is required when SKU is provided",
        });
      } else {
        const priceNum = parseFloat(itemPrice);
        if (isNaN(priceNum) || priceNum < 0) {
          errors.push({
            row: rowNumber,
            field: "item_price",
            message: "Item price must be a valid positive number",
          });
        }
      }
    }

    if (!hasBrand && !hasPackage && !hasItem) {
      warnings.push("Empty row - no brand, package, or item data");
    }

    if (hasItem && !hasPackage) {
      warnings.push("Item has no package link (will be unassigned)");
    }

    rows.push({
      rowNumber,
      raw: row,
      hasBrand,
      hasPackage,
      hasItem,
      errors,
      warnings,
    });
  }

  return { rows, parseErrors };
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;

    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file") as File | null;
      const action = formData.get("action") as string;

      if (!file) {
        return NextResponse.json({ error: "No file provided" }, { status: 400 });
      }

      if (file.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB` },
          { status: 400 }
        );
      }

      const csvContent = await file.text();
      const { rows, parseErrors } = parseAndValidateRows(csvContent);

      if (action === "preview") {
        const allErrors = [
          ...parseErrors.map((msg) => ({ row: 0, field: "parse", message: msg })),
          ...rows.flatMap((r) => r.errors),
        ];

        const preview = rows.slice(0, 100).map((r) => ({
          rowNumber: r.rowNumber,
          brandName: r.raw.brand_name.trim() || null,
          packageName: r.raw.package_name.trim() || null,
          itemSku: r.raw.item_sku.trim() || null,
          itemName: r.raw.item_name.trim() || null,
          itemPrice: r.raw.item_price.trim() || null,
          itemExternalId: r.raw.item_external_id.trim() || null,
          hasBrand: r.hasBrand,
          hasPackage: r.hasPackage,
          hasItem: r.hasItem,
          errors: r.errors,
          warnings: r.warnings,
          status: r.errors.length > 0 ? "error" : r.warnings.length > 0 ? "warning" : "ok",
        }));

        const hasErrors = allErrors.length > 0;
        const totalBrands = new Set(rows.filter((r) => r.hasBrand).map((r) => r.raw.brand_name.trim().toLowerCase())).size;
        const totalPackages = new Set(
          rows
            .filter((r) => r.hasPackage && r.hasBrand)
            .map((r) => `${r.raw.brand_name.trim().toLowerCase()}|${r.raw.package_name.trim().toLowerCase()}`)
        ).size;
        const totalItems = new Set(rows.filter((r) => r.hasItem).map((r) => r.raw.item_sku.trim().toLowerCase())).size;

        return NextResponse.json({
          success: true,
          preview,
          summary: {
            totalRows: rows.length,
            uniqueBrands: totalBrands,
            uniquePackages: totalPackages,
            uniqueItems: totalItems,
            errorCount: allErrors.length,
            warningCount: rows.filter((r) => r.warnings.length > 0).length,
          },
          errors: allErrors,
          canImport: !hasErrors,
        });
      }

      if (action === "import") {
        const result = await performImport(accountId, rows);
        return NextResponse.json({
          success: true,
          result,
        });
      }

      return NextResponse.json({ error: "Invalid action. Use 'preview' or 'import'" }, { status: 400 });
    }

    return NextResponse.json({ error: "Invalid content type" }, { status: 400 });
  } catch (error) {
    console.error("Import error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

async function performImport(accountId: string, rows: ParsedRow[]): Promise<ImportResult> {
  const result: ImportResult = {
    brands: { created: 0, updated: 0 },
    packages: { created: 0, updated: 0 },
    items: { created: 0, updated: 0 },
    errors: [],
    totalRows: rows.length,
  };

  const validRows = rows.filter((r) => r.errors.length === 0);

  const brandCache = new Map<string, string>(); // lowercase name -> id
  const packageCache = new Map<string, string>(); // "brandId|lowercase name" -> id

  const existingBrands = await db.query.brands.findMany({
    where: eq(brands.accountId, accountId),
  });
  for (const b of existingBrands) {
    brandCache.set(b.name.toLowerCase().trim(), b.id);
  }

  const existingPackages = await db.query.packages.findMany({
    where: eq(packages.accountId, accountId),
  });
  for (const p of existingPackages) {
    packageCache.set(`${p.brandId}|${p.name.toLowerCase().trim()}`, p.id);
  }

  const existingItems = await db.query.items.findMany({
    where: eq(items.accountId, accountId),
  });
  const itemCache = new Map<string, string>();
  for (const item of existingItems) {
    itemCache.set(item.sku.toLowerCase().trim(), item.id);
  }

  for (const row of validRows) {
    const { raw, hasBrand, hasPackage, hasItem } = row;

    let brandId: string | null = null;
    let packageId: string | null = null;

    if (hasBrand) {
      const brandNameLower = raw.brand_name.trim().toLowerCase();
      const existingBrandId = brandCache.get(brandNameLower);

      if (existingBrandId) {
        const updateData: Record<string, string | null> = {};
        if (raw.brand_description.trim()) {
          updateData.description = raw.brand_description.trim();
        }
        if (raw.manufacturer_name.trim()) {
          updateData.manufacturerName = raw.manufacturer_name.trim();
        }
        if (Object.keys(updateData).length > 0) {
          await db
            .update(brands)
            .set({ ...updateData, updatedAt: new Date() })
            .where(and(eq(brands.id, existingBrandId), eq(brands.accountId, accountId)));
          result.brands.updated++;
        }
        brandId = existingBrandId;
      } else {
        const [newBrand] = await db
          .insert(brands)
          .values({
            accountId,
            name: raw.brand_name.trim(),
            description: raw.brand_description.trim() || null,
            manufacturerName: raw.manufacturer_name.trim() || null,
          })
          .returning();
        brandId = newBrand.id;
        brandCache.set(brandNameLower, brandId);
        result.brands.created++;
      }
    }

    if (hasPackage && brandId) {
      const packageKey = `${brandId}|${raw.package_name.trim().toLowerCase()}`;
      const existingPackageId = packageCache.get(packageKey);

      if (existingPackageId) {
        const updateData: Record<string, string | null> = {};
        if (raw.package_size.trim()) {
          updateData.size = raw.package_size.trim();
        }
        if (raw.package_unit.trim()) {
          updateData.unit = raw.package_unit.trim();
        }
        if (raw.package_description.trim()) {
          updateData.description = raw.package_description.trim();
        }
        if (Object.keys(updateData).length > 0) {
          await db
            .update(packages)
            .set({ ...updateData, updatedAt: new Date() })
            .where(and(eq(packages.id, existingPackageId), eq(packages.accountId, accountId)));
          result.packages.updated++;
        }
        packageId = existingPackageId;
      } else {
        const [newPackage] = await db
          .insert(packages)
          .values({
            accountId,
            brandId,
            name: raw.package_name.trim(),
            size: raw.package_size.trim() || null,
            unit: raw.package_unit.trim() || null,
            description: raw.package_description.trim() || null,
          })
          .returning();
        packageId = newPackage.id;
        packageCache.set(packageKey, packageId);
        result.packages.created++;
      }
    }

    if (hasItem) {
      const skuLower = raw.item_sku.trim().toLowerCase();
      const existingItemId = itemCache.get(skuLower);

      if (existingItemId) {
        await db
          .update(items)
          .set({
            name: raw.item_name.trim(),
            price: raw.item_price.trim(),
            upc: raw.item_upc.trim() || null,
            description: raw.item_description.trim() || null,
            externalId: raw.item_external_id.trim() || null,
            packageId: packageId,
            updatedAt: new Date(),
          })
          .where(and(eq(items.id, existingItemId), eq(items.accountId, accountId)));
        result.items.updated++;
      } else {
        const [newItem] = await db
          .insert(items)
          .values({
            accountId,
            name: raw.item_name.trim(),
            sku: raw.item_sku.trim(),
            price: raw.item_price.trim(),
            upc: raw.item_upc.trim() || null,
            description: raw.item_description.trim() || null,
            externalId: raw.item_external_id.trim() || null,
            packageId: packageId,
          })
          .returning();
        itemCache.set(skuLower, newItem.id);
        result.items.created++;
      }
    }
  }

  return result;
}
