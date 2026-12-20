import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { brands, packages, items, imports, importPriceChanges } from "@/db/schema";
import { eq, and, sql } from "drizzle-orm";
import { IMPORT_RETENTION, hasReview } from "@/lib/import-history";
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
import {
  parseAndValidateRows,
  platenSkipBreakdown,
  type PlatenParsedRow as ParsedRow,
  type PlatenValidationError as ValidationError,
} from "@/lib/platen-csv";
import { performPlatenImportTx } from "@/lib/platen/store";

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

type ImportFormat = "platen" | "shopify";

interface ImportResult {
  brands: { created: number; updated: number };
  packages: { created: number; updated: number };
  items: { created: number; updated: number; pricesChanged: number };
  errors: ValidationError[];
  totalRows: number;
  importId?: string;
  priceChanges: PriceChange[];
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
        const outcome = await runImportTransaction(async (tx, progress) => {
          const applied = await performPlatenImportTx(
            tx,
            accountId,
            rows,
            file.name,
            progress
          );
          const result: ImportResult = {
            brands: applied.counts.brands,
            packages: applied.counts.packages,
            items: {
              created: applied.counts.items.created,
              updated: applied.counts.items.updated,
              pricesChanged: applied.counts.items.pricesChanged,
            },
            errors: [],
            totalRows: applied.totalRows,
            importId: applied.importId,
            priceChanges: applied.priceChanges,
          };
          return result;
        });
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
