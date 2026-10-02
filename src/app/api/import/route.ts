import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { brands, packages, items, imports, importPriceChanges } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { IMPORT_RETENTION, hasReview } from "@/lib/import-history";
import Papa from "papaparse";
import { z } from "zod";
import { parsePrice } from "@/lib/price";
import {
  isShopifyFormat,
  parseShopifyCsv,
  transformShopifyToPlaten,
  computeSummary,
  resolvePackageLink,
  type ShopifyToPlatenResult,
  type SkippedRow,
  type FlaggedRow,
  type ShopifyParseResult,
  shopifySkipBreakdown,
} from "@/lib/shopify-csv";
import { buildSkipBreakdown, type SkipBreakdown, type SkipEntry } from "@/lib/import-skips";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Record one import run plus its change rows, then prune the tenant's runs
 * beyond IMPORT_RETENTION (oldest first) in the same transaction. Change rows
 * of pruned runs cascade. Returns the run id when it has something to review.
 */
async function recordImportRun(
  tx: Tx,
  run: {
    accountId: string;
    format: "shopify" | "platen";
    fileName?: string;
    created: number;
    updated: number;
    priceChanges: PriceChange[];
    newItems: { itemId: string; price: string; rowIndex: number }[];
  }
): Promise<string | undefined> {
  const [importRecord] = await tx
    .insert(imports)
    .values({
      accountId: run.accountId,
      format: run.format,
      fileName: run.fileName || null,
      itemsCreated: String(run.created),
      itemsUpdated: String(run.updated),
      pricesChanged: String(run.priceChanges.length),
    })
    .returning();

  if (run.priceChanges.length > 0 || run.newItems.length > 0) {
    await tx.insert(importPriceChanges).values([
      ...run.priceChanges.map((pc) => ({
        importId: importRecord.id,
        itemId: pc.itemId,
        oldPrice: pc.oldPrice,
        newPrice: pc.newPrice,
        rowIndex: pc.rowIndex,
      })),
      ...run.newItems.map((n) => ({
        importId: importRecord.id,
        itemId: n.itemId,
        oldPrice: null,
        newPrice: n.price || "0",
        isNew: true,
        rowIndex: n.rowIndex,
      })),
    ]);
  }

  await tx.execute(sql`
    delete from imports
    where account_id = ${run.accountId}
      and id not in (
        select id from imports where account_id = ${run.accountId}
        order by created_at desc, id desc
        limit ${IMPORT_RETENTION}
      )`);

  return hasReview({ itemsCreated: run.newItems.length, pricesChanged: run.priceChanges.length })
    ? importRecord.id
    : undefined;
}

interface PriceChange {
  itemId: string;
  oldPrice: string;
  newPrice: string;
  /** CSV row number (header = row 1); keeps print order = CSV order. */
  rowIndex: number;
}

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const MAX_ROWS = 10000;

type ImportFormat = "platen" | "shopify";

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
  raw: CsvRow & { item_sku_generated?: boolean; item_compare_at_price?: string };
  hasBrand: boolean;
  hasPackage: boolean;
  hasItem: boolean;
  errors: ValidationError[];
  warnings: string[];
  /** Set when this row's SKU already appeared earlier in the file (first occurrence wins). */
  duplicateOfRow?: number;
}

interface ImportResult {
  brands: { created: number; updated: number };
  packages: { created: number; updated: number };
  items: { created: number; updated: number; pricesChanged: number };
  errors: ValidationError[];
  totalRows: number;
  importId?: string;
  priceChanges: PriceChange[];
}

/**
 * Skipped-rows breakdown for the Platen CSV path (#53). Preview includes rows
 * with errors ("error"); an import never has any (it is refused instead).
 * Each row counts once: error, then duplicate SKU, then empty row.
 */
function platenSkipBreakdown(rows: ParsedRow[], opts: { includeErrors?: boolean } = {}): SkipBreakdown {
  const entries: SkipEntry[] = [];
  for (const r of rows) {
    if (opts.includeErrors && r.errors.length > 0) entries.push({ rowNumber: r.rowNumber, reason: "error" });
  }
  for (const r of rows) {
    if (r.errors.length > 0) continue;
    if (r.duplicateOfRow !== undefined) entries.push({ rowNumber: r.rowNumber, reason: "duplicate_sku" });
    else if (!r.hasBrand && !r.hasPackage && !r.hasItem) entries.push({ rowNumber: r.rowNumber, reason: "empty_row" });
  }
  return buildSkipBreakdown(entries);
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
  const seenSkus = new Map<string, number>();

  for (let i = 0; i < parseResult.data.length; i++) {
    if (i >= MAX_ROWS) {
      parseErrors.push(`File exceeds maximum of ${MAX_ROWS} rows. Only first ${MAX_ROWS} rows will be processed.`);
      break;
    }

    const rawRow = parseResult.data[i];
    const rowNumber = i + 2;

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
        // Same parser the Shopify path uses (#48); import writes the
        // normalized value, so preview and import agree.
        const price = parsePrice(itemPrice);
        if (price.ok) {
          row.item_price = price.value;
        } else {
          errors.push({
            row: rowNumber,
            field: "item_price",
            message: price.message,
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

    // Duplicate SKU inside one file: the first occurrence wins (matched
    // case-insensitively, like the upsert key). Later rows are skipped on
    // import, never written or used as updates (same rule as Shopify, #47).
    let duplicateOfRow: number | undefined;
    if (hasItem) {
      const skuKey = itemSku.toLowerCase();
      duplicateOfRow = seenSkus.get(skuKey);
      if (duplicateOfRow !== undefined) {
        warnings.push(
          `Duplicate SKU: row ${rowNumber} repeats row ${duplicateOfRow}. Row ${duplicateOfRow} wins; this row is skipped.`
        );
      } else {
        seenSkus.set(skuKey, rowNumber);
      }
    }

    rows.push({
      rowNumber,
      raw: row,
      hasBrand,
      hasPackage,
      hasItem,
      errors,
      warnings,
      duplicateOfRow,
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

      const formatParam = formData.get("format") as string | null;
      const detectedFormat: ImportFormat = isShopifyFormat(csvContent) ? "shopify" : "platen";
      const format: ImportFormat = formatParam === "shopify" || formatParam === "platen"
        ? formatParam
        : detectedFormat;

      if (format === "shopify") {
        return handleShopifyImport(csvContent, action, accountId, file.name);
      }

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
            duplicateSkuRows: rows.filter((r) => r.duplicateOfRow !== undefined).map((r) => r.rowNumber),
            skippedBreakdown: platenSkipBreakdown(rows, { includeErrors: true }),
          },
          errors: allErrors,
          canImport: !hasErrors,
        });
      }

      if (action === "import") {
        // Same validation as preview: any rejected row blocks the whole import.
        const errors = [
          ...parseErrors.map((msg) => ({ row: 0, field: "parse", message: msg })),
          ...rows.flatMap((r) => r.errors),
        ];
        if (errors.length > 0) {
          return validationFailedResponse(errors);
        }
        const outcome = await runImportTransaction((tx, progress) =>
          performImport(tx, progress, accountId, rows, file.name)
        );
        if (!outcome.ok) {
          return outcome.response;
        }
        return NextResponse.json({
          success: true,
          result: {
            ...outcome.result,
            skippedDuplicateSkuRows: rows.filter((r) => r.duplicateOfRow !== undefined).map((r) => r.rowNumber),
            skippedBreakdown: platenSkipBreakdown(rows),
          },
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

async function handleShopifyImport(
  csvContent: string,
  action: string,
  accountId: string,
  fileName?: string
): Promise<NextResponse> {
  const parseResult = parseShopifyCsv(csvContent);
  const transformed = transformShopifyToPlaten(parseResult);
  const summary = computeSummary(parseResult);

  if (action === "preview") {
    const preview = transformed.rows.slice(0, 100).map((row, idx) => {
      const item = parseResult.items[idx];
      const itemWarnings = item?.warnings || [];
      const skuDisplay = item?.skuGenerated ? null : row.item_sku;

      return {
        rowNumber: item?.sourceRowNumber || idx + 2,
        brandName: row.brand_name || null,
        packageName: row.package_name || null,
        itemSku: skuDisplay,
        itemSkuGenerated: item?.skuGenerated || false,
        itemName: row.item_name || null,
        itemPrice: row.item_price || null,
        itemCompareAtPrice: row.item_compare_at_price || null,
        itemExternalId: row.item_external_id || null,
        hasBrand: !!row.brand_name,
        hasPackage: !!row.package_name,
        hasItem: !!row.item_sku,
        errors: [] as ValidationError[],
        warnings: itemWarnings,
        status: (itemWarnings.length > 0 ? "warning" : "ok") as "ok" | "warning" | "error",
      };
    });

    // Rows the price parser rejected are shown as errors, in row order.
    for (const bad of parseResult.invalid) {
      preview.push({
        rowNumber: bad.rowNumber,
        brandName: null,
        packageName: null,
        itemSku: null,
        itemSkuGenerated: false,
        itemName: null,
        itemPrice: bad.value || null,
        itemCompareAtPrice: null,
        itemExternalId: null,
        hasBrand: false,
        hasPackage: false,
        hasItem: false,
        errors: [{ row: bad.rowNumber, field: bad.field, message: bad.message }],
        warnings: [],
        status: "error",
      });
    }
    // Duplicate SKUs (#47): shown with their row numbers, skipped on import.
    for (const dup of parseResult.skipped) {
      if (dup.reason !== "duplicate_sku") continue;
      preview.push({
        rowNumber: dup.rowNumber,
        brandName: null,
        packageName: null,
        itemSku: dup.sku ?? null,
        itemSkuGenerated: false,
        itemName: dup.title ?? null,
        itemPrice: null,
        itemCompareAtPrice: null,
        itemExternalId: null,
        hasBrand: false,
        hasPackage: false,
        hasItem: false,
        errors: [],
        warnings: [`Duplicate SKU: row ${dup.rowNumber} repeats row ${dup.duplicateOfRow}. Row ${dup.duplicateOfRow} wins; this row is skipped.`],
        status: "warning",
      });
    }
    preview.sort((a, b) => a.rowNumber - b.rowNumber);

    const allErrors = shopifyValidationErrors(parseResult);

    return NextResponse.json({
      success: true,
      format: "shopify",
      detectedFormat: transformed.detectedFormat,
      preview,
      summary: {
        products: summary.totalProducts,
        variantsToTags: summary.totalVariants,
        uniqueBrands: summary.uniqueBrands,
        skipped: summary.skippedCount,
        skippedByReason: summary.skippedByReason,
        flagged: summary.flaggedCount,
        flaggedByReason: summary.flaggedByReason,
        errorCount: allErrors.length,
        headerErrors: parseResult.headerErrors,
        skippedBreakdown: shopifySkipBreakdown(parseResult, { includeInvalid: true }),
      },
      skipped: transformed.skipped,
      flagged: transformed.flagged,
      errors: allErrors,
      canImport: allErrors.length === 0,
    });
  }

  if (action === "import") {
    // Same validation as preview: any rejected row blocks the whole import.
    const errors = shopifyValidationErrors(parseResult);
    if (errors.length > 0) {
      return validationFailedResponse(errors);
    }
    const rows = transformShopifyRowsToParsedRows(transformed, parseResult);
    const outcome = await runImportTransaction((tx, progress) =>
      performShopifyImport(tx, progress, accountId, rows, transformed.rows, fileName)
    );
    if (!outcome.ok) {
      return outcome.response;
    }
    const result = outcome.result;
    return NextResponse.json({
      success: true,
      format: "shopify",
      result: {
        ...result,
        summary: {
          products: summary.totalProducts,
          variantsToTags: summary.totalVariants,
          skipped: summary.skippedCount,
          skippedByReason: summary.skippedByReason,
          flagged: summary.flaggedCount,
          flaggedByReason: summary.flaggedByReason,
          skippedBreakdown: shopifySkipBreakdown(parseResult),
        },
      },
    });
  }

  return NextResponse.json({ error: "Invalid action. Use 'preview' or 'import'" }, { status: 400 });
}

/**
 * Errors that block a Shopify import. Preview and import both use this, so
 * the preview's canImport and the import's accept/reject always agree (#48).
 */
function shopifyValidationErrors(parseResult: ShopifyParseResult): ValidationError[] {
  return [
    ...parseResult.headerErrors.map((msg) => ({ row: 0, field: "header", message: msg })),
    ...parseResult.parseErrors.map((msg) => ({ row: 0, field: "parse", message: msg })),
    ...parseResult.invalid.map((bad) => ({ row: bad.rowNumber, field: bad.field, message: bad.message })),
  ];
}

function validationFailedResponse(errors: ValidationError[]): NextResponse {
  const failedRows = Array.from(new Set(errors.map((e) => e.row).filter((n) => n > 0))).sort((a, b) => a - b);
  const headerMessages = errors.filter((e) => e.field === "header").map((e) => e.message);
  const rowsPart = failedRows.length > 0
    ? `fix row${failedRows.length === 1 ? "" : "s"} ${failedRows.join(", ")} and try again.`
    : "";
  const message = headerMessages.length > 0
    ? `Import rejected: ${headerMessages.join(" ")}${rowsPart ? ` Also ${rowsPart}` : ""} Nothing was imported.`
    : rowsPart
      ? `Import rejected: ${rowsPart} Nothing was imported.`
      : "Import rejected: the file could not be parsed. Nothing was imported.";
  return NextResponse.json(
    {
      success: false,
      error: message,
      failedRows,
      errors,
    },
    { status: 422 }
  );
}

class ImportRowError extends Error {
  constructor(public rowNumber: number, public cause: unknown) {
    super(`Import failed at row ${rowNumber}`);
  }
}

/** Postgres data-exception (22xxx) or integrity-constraint (23xxx) error. */
function isRowDataError(error: unknown): boolean {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && (code.startsWith("22") || code.startsWith("23"));
}

/**
 * Runs every import write in one transaction, so a failure leaves no partial
 * rows (#48). A row whose data the database rejects returns 422 with its row
 * number; anything else is re-thrown (the transaction is still rolled back).
 */
async function runImportTransaction(
  work: (tx: Tx, progress: { rowNumber: number }) => Promise<ImportResult>
): Promise<{ ok: true; result: ImportResult } | { ok: false; response: NextResponse }> {
  const progress = { rowNumber: 0 };
  try {
    const result = await db.transaction((tx) => work(tx, progress));
    return { ok: true, result };
  } catch (error) {
    if (progress.rowNumber > 0 && isRowDataError(error)) {
      console.error(new ImportRowError(progress.rowNumber, error));
      const response = validationFailedResponse([
        {
          row: progress.rowNumber,
          field: "row",
          message: `Row ${progress.rowNumber} could not be saved: ${(error as Error).message}`,
        },
      ]);
      return { ok: false, response };
    }
    throw error;
  }
}

function transformShopifyRowsToParsedRows(
  transformed: ShopifyToPlatenResult,
  parseResult: ShopifyParseResult
): ParsedRow[] {
  return transformed.rows.map((row, idx) => ({
    rowNumber: parseResult.items[idx]?.sourceRowNumber ?? idx + 2,
    raw: {
      manufacturer_name: "",
      brand_name: row.brand_name,
      brand_description: "",
      package_name: row.package_name,
      package_size: "",
      package_unit: "",
      package_description: "",
      item_name: row.item_name,
      item_sku: row.item_sku,
      item_sku_generated: row.item_sku_generated,
      item_price: row.item_price,
      item_compare_at_price: row.item_compare_at_price,
      item_upc: row.item_upc,
      item_description: "",
      item_external_id: row.item_external_id,
    },
    hasBrand: !!row.brand_name,
    hasPackage: !!row.package_name,
    hasItem: !!row.item_sku,
    errors: [],
    warnings: [],
  }));
}

interface ShopifyImportRow {
  brand_name: string;
  package_name: string;
  item_name: string;
  item_sku: string;
  item_sku_generated: boolean;
  item_price: string;
  item_compare_at_price: string;
  item_upc: string;
  item_external_id: string;
}

async function performShopifyImport(
  tx: Tx,
  progress: { rowNumber: number },
  accountId: string,
  rows: ParsedRow[],
  shopifyRows: ShopifyImportRow[],
  fileName?: string
): Promise<ImportResult> {
  const result: ImportResult = {
    brands: { created: 0, updated: 0 },
    packages: { created: 0, updated: 0 },
    items: { created: 0, updated: 0, pricesChanged: 0 },
    errors: [],
    totalRows: rows.length,
    priceChanges: [],
  };

  const priceChanges: PriceChange[] = [];
  const newItems: { itemId: string; price: string; rowIndex: number }[] = [];

  const brandCache = new Map<string, string>();
  const packageCache = new Map<string, string>();

  const existingBrands = await tx.query.brands.findMany({
    where: eq(brands.accountId, accountId),
  });
  for (const b of existingBrands) {
    brandCache.set(b.name.toLowerCase().trim(), b.id);
  }

  const existingPackages = await tx.query.packages.findMany({
    where: eq(packages.accountId, accountId),
  });
  // Default (brand-level) packages are keyed apart from named packages, so a
  // seeded package that happens to be named after its brand is never reused
  // as, or flagged as, a default package.
  const packageKey = (brandId: string, link: { name: string; isDefault: boolean }) =>
    link.isDefault ? `${brandId}|\u0000default` : `${brandId}|${link.name.toLowerCase().trim()}`;
  for (const p of existingPackages) {
    packageCache.set(packageKey(p.brandId, { name: p.name, isDefault: p.isDefault }), p.id);
  }

  const existingItems = await tx.query.items.findMany({
    where: eq(items.accountId, accountId),
  });
  const itemCache = new Map<string, { id: string; price: string }>();
  for (const item of existingItems) {
    itemCache.set(item.sku.toLowerCase().trim(), { id: item.id, price: item.price });
  }

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const shopifyRow = shopifyRows[i];
    progress.rowNumber = row.rowNumber;
    const { raw, hasBrand, hasItem } = row;
    // A Default Title variant has no package of its own; link it to the
    // brand's default package so the Vendor (brand) is not dropped (#44).
    const packageLink = resolvePackageLink(raw.brand_name, raw.package_name);

    let brandId: string | null = null;
    let packageId: string | null = null;

    if (hasBrand) {
      const brandNameLower = raw.brand_name.trim().toLowerCase();
      const existingBrandId = brandCache.get(brandNameLower);

      if (existingBrandId) {
        brandId = existingBrandId;
      } else {
        const [newBrand] = await tx
          .insert(brands)
          .values({
            accountId,
            name: raw.brand_name.trim(),
            description: null,
            manufacturerName: null,
          })
          .returning();
        brandId = newBrand.id;
        brandCache.set(brandNameLower, brandId);
        result.brands.created++;
      }
    }

    if (brandId) {
      const key = packageKey(brandId, packageLink);
      const existingPackageId = packageCache.get(key);

      if (existingPackageId) {
        packageId = existingPackageId;
      } else {
        const [newPackage] = await tx
          .insert(packages)
          .values({
            accountId,
            brandId,
            name: packageLink.name,
            size: null,
            unit: null,
            description: null,
            isDefault: packageLink.isDefault,
          })
          .returning();
        packageId = newPackage.id;
        packageCache.set(key, packageId);
        result.packages.created++;
      }
    }

    if (hasItem) {
      const skuLower = raw.item_sku.trim().toLowerCase();
      const existingItem = itemCache.get(skuLower);
      const skuGenerated = shopifyRow?.item_sku_generated || false;
      const compareAtPrice = raw.item_compare_at_price?.trim() || null;

      if (existingItem) {
        const oldPrice = parseFloat(existingItem.price).toFixed(2);
        const newPrice = parseFloat(raw.item_price.trim()).toFixed(2);
        const priceChanged = oldPrice !== newPrice;

        await tx
          .update(items)
          .set({
            name: raw.item_name.trim(),
            price: raw.item_price.trim(),
            compareAtPrice: compareAtPrice,
            upc: raw.item_upc.trim() || null,
            externalId: raw.item_external_id.trim() || null,
            skuGenerated: skuGenerated,
            packageId: packageId,
            updatedAt: new Date(),
          })
          .where(and(eq(items.id, existingItem.id), eq(items.accountId, accountId)));

        result.items.updated++;
        if (priceChanged) {
          result.items.pricesChanged++;
          priceChanges.push({
            itemId: existingItem.id,
            oldPrice,
            newPrice,
            rowIndex: row.rowNumber,
          });
        }
      } else {
        const [newItem] = await tx
          .insert(items)
          .values({
            accountId,
            name: raw.item_name.trim(),
            sku: raw.item_sku.trim(),
            skuGenerated: skuGenerated,
            price: raw.item_price.trim(),
            compareAtPrice: compareAtPrice,
            upc: raw.item_upc.trim() || null,
            externalId: raw.item_external_id.trim() || null,
            packageId: packageId,
          })
          .returning();
        itemCache.set(skuLower, { id: newItem.id, price: raw.item_price.trim() });
        newItems.push({ itemId: newItem.id, price: raw.item_price.trim(), rowIndex: row.rowNumber });
        result.items.created++;
      }
    }
  }

  progress.rowNumber = 0;
  result.priceChanges = priceChanges;

  // Every run is recorded (#55 history), and the tenant keeps its newest
  // IMPORT_RETENTION runs. importId is only returned when there is something
  // to review, so the result screen links to Print changed only then.
  result.importId = await recordImportRun(tx, {
    accountId,
    format: "shopify",
    fileName,
    created: result.items.created,
    updated: result.items.updated,
    priceChanges,
    newItems,
  });

  return result;
}

async function performImport(
  tx: Tx,
  progress: { rowNumber: number },
  accountId: string,
  rows: ParsedRow[],
  fileName?: string
): Promise<ImportResult> {
  const result: ImportResult = {
    brands: { created: 0, updated: 0 },
    packages: { created: 0, updated: 0 },
    items: { created: 0, updated: 0, pricesChanged: 0 },
    errors: [],
    totalRows: rows.length,
    priceChanges: [],
  };

  const priceChanges: PriceChange[] = [];
  const newItems: { itemId: string; price: string; rowIndex: number }[] = [];
  const validRows = rows.filter((r) => r.errors.length === 0 && r.duplicateOfRow === undefined);

  const brandCache = new Map<string, string>();
  const packageCache = new Map<string, string>();

  const existingBrands = await tx.query.brands.findMany({
    where: eq(brands.accountId, accountId),
  });
  // Summary counts (#import summary): a brand/package counts as "updated" at
  // most once per import, only if it existed before this import and a field
  // really changed. One created earlier in this same import never counts as
  // updated, even when a later row adds a description.
  const brandFields = new Map<string, { description: string | null; manufacturerName: string | null }>();
  const packageFields = new Map<string, { size: string | null; unit: string | null; description: string | null }>();
  const createdBrandIds = new Set<string>();
  const updatedBrandIds = new Set<string>();
  const createdPackageIds = new Set<string>();
  const updatedPackageIds = new Set<string>();

  for (const b of existingBrands) {
    brandCache.set(b.name.toLowerCase().trim(), b.id);
    brandFields.set(b.id, { description: b.description, manufacturerName: b.manufacturerName });
  }

  const existingPackages = await tx.query.packages.findMany({
    where: eq(packages.accountId, accountId),
  });
  for (const p of existingPackages) {
    packageCache.set(`${p.brandId}|${p.name.toLowerCase().trim()}`, p.id);
    packageFields.set(p.id, { size: p.size, unit: p.unit, description: p.description });
  }

  const existingItems = await tx.query.items.findMany({
    where: eq(items.accountId, accountId),
  });
  const itemCache = new Map<string, { id: string; price: string }>();
  for (const item of existingItems) {
    itemCache.set(item.sku.toLowerCase().trim(), { id: item.id, price: item.price });
  }

  for (const row of validRows) {
    progress.rowNumber = row.rowNumber;
    const { raw, hasBrand, hasPackage, hasItem } = row;

    let brandId: string | null = null;
    let packageId: string | null = null;

    if (hasBrand) {
      const brandNameLower = raw.brand_name.trim().toLowerCase();
      const existingBrandId = brandCache.get(brandNameLower);

      if (existingBrandId) {
        const current = brandFields.get(existingBrandId) ?? { description: null, manufacturerName: null };
        const updateData: { description?: string; manufacturerName?: string } = {};
        const description = raw.brand_description.trim();
        const manufacturerName = raw.manufacturer_name.trim();
        if (description && description !== current.description) updateData.description = description;
        if (manufacturerName && manufacturerName !== current.manufacturerName) {
          updateData.manufacturerName = manufacturerName;
        }
        if (Object.keys(updateData).length > 0) {
          await tx
            .update(brands)
            .set({ ...updateData, updatedAt: new Date() })
            .where(and(eq(brands.id, existingBrandId), eq(brands.accountId, accountId)));
          brandFields.set(existingBrandId, { ...current, ...updateData });
          if (!createdBrandIds.has(existingBrandId)) updatedBrandIds.add(existingBrandId);
        }
        brandId = existingBrandId;
      } else {
        const [newBrand] = await tx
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
        brandFields.set(brandId, {
          description: raw.brand_description.trim() || null,
          manufacturerName: raw.manufacturer_name.trim() || null,
        });
        createdBrandIds.add(brandId);
        result.brands.created++;
      }
    }

    if (hasPackage && brandId) {
      const packageKey = `${brandId}|${raw.package_name.trim().toLowerCase()}`;
      const existingPackageId = packageCache.get(packageKey);

      if (existingPackageId) {
        const current = packageFields.get(existingPackageId) ?? { size: null, unit: null, description: null };
        const updateData: { size?: string; unit?: string; description?: string } = {};
        const size = raw.package_size.trim();
        const unit = raw.package_unit.trim();
        const description = raw.package_description.trim();
        if (size && size !== current.size) updateData.size = size;
        if (unit && unit !== current.unit) updateData.unit = unit;
        if (description && description !== current.description) updateData.description = description;
        if (Object.keys(updateData).length > 0) {
          await tx
            .update(packages)
            .set({ ...updateData, updatedAt: new Date() })
            .where(and(eq(packages.id, existingPackageId), eq(packages.accountId, accountId)));
          packageFields.set(existingPackageId, { ...current, ...updateData });
          if (!createdPackageIds.has(existingPackageId)) updatedPackageIds.add(existingPackageId);
        }
        packageId = existingPackageId;
      } else {
        const [newPackage] = await tx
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
        packageFields.set(packageId, {
          size: raw.package_size.trim() || null,
          unit: raw.package_unit.trim() || null,
          description: raw.package_description.trim() || null,
        });
        createdPackageIds.add(packageId);
        result.packages.created++;
      }
    }

    if (hasItem) {
      const skuLower = raw.item_sku.trim().toLowerCase();
      const existingItem = itemCache.get(skuLower);

      if (existingItem) {
        const oldPrice = parseFloat(existingItem.price).toFixed(2);
        const newPrice = parseFloat(raw.item_price.trim()).toFixed(2);
        const priceChanged = oldPrice !== newPrice;

        await tx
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
          .where(and(eq(items.id, existingItem.id), eq(items.accountId, accountId)));
        result.items.updated++;
        if (priceChanged) {
          result.items.pricesChanged++;
          priceChanges.push({
            itemId: existingItem.id,
            oldPrice,
            newPrice,
            rowIndex: row.rowNumber,
          });
        }
      } else {
        const [newItem] = await tx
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
        itemCache.set(skuLower, { id: newItem.id, price: raw.item_price.trim() });
        newItems.push({ itemId: newItem.id, price: raw.item_price.trim(), rowIndex: row.rowNumber });
        result.items.created++;
      }
    }
  }

  progress.rowNumber = 0;
  result.brands.updated = updatedBrandIds.size;
  result.packages.updated = updatedPackageIds.size;
  result.priceChanges = priceChanges;

  // Every run is recorded (#55 history), and the tenant keeps its newest
  // IMPORT_RETENTION runs. importId is only returned when there is something
  // to review, so the result screen links to Print changed only then.
  result.importId = await recordImportRun(tx, {
    accountId,
    format: "platen",
    fileName,
    created: result.items.created,
    updated: result.items.updated,
    priceChanges,
    newItems,
  });

  return result;
}
