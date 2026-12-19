/**
 * Platen-format catalog CSV parser.
 *
 * Same validation the import API uses for preview and import
 * (src/app/api/import/route.ts). Extracted so evals and unit tests can
 * call the real parser without standing up HTTP or a database.
 *
 * Extra columns (e.g. Was/Now promo fields) are ignored — Zod strips
 * unknown keys. Compare-at / Was/Now rendering lives on the Shopify path
 * today; Platen CSV keeps a single item_price.
 */

import Papa from "papaparse";
import { z } from "zod";
import { parsePrice } from "./price";
import { buildSkipBreakdown, type SkipBreakdown, type SkipEntry } from "./import-skips";

export const PLATEN_CSV_MAX_ROWS = 10000;

export const platenRowSchema = z.object({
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

export type PlatenCsvRow = z.infer<typeof platenRowSchema>;

export interface PlatenValidationError {
  row: number;
  field: string;
  message: string;
}

export interface PlatenParsedRow {
  rowNumber: number;
  raw: PlatenCsvRow & { item_sku_generated?: boolean; item_compare_at_price?: string };
  hasBrand: boolean;
  hasPackage: boolean;
  hasItem: boolean;
  errors: PlatenValidationError[];
  warnings: string[];
  /** Set when this row's SKU already appeared earlier in the file (first occurrence wins). */
  duplicateOfRow?: number;
}

/**
 * Skipped-rows breakdown for the Platen CSV path (#53). Preview includes rows
 * with errors ("error"); an import never has any (it is refused instead).
 * Each row counts once: error, then duplicate SKU, then empty row.
 */
export function platenSkipBreakdown(
  rows: PlatenParsedRow[],
  opts: { includeErrors?: boolean } = {}
): SkipBreakdown {
  const entries: SkipEntry[] = [];
  for (const r of rows) {
    if (opts.includeErrors && r.errors.length > 0) {
      entries.push({ rowNumber: r.rowNumber, reason: "error" });
    }
  }
  for (const r of rows) {
    if (r.errors.length > 0) continue;
    if (r.duplicateOfRow !== undefined) {
      entries.push({ rowNumber: r.rowNumber, reason: "duplicate_sku" });
    } else if (!r.hasBrand && !r.hasPackage && !r.hasItem) {
      entries.push({ rowNumber: r.rowNumber, reason: "empty_row" });
    }
  }
  return buildSkipBreakdown(entries);
}

export function parseAndValidateRows(csvContent: string): {
  rows: PlatenParsedRow[];
  parseErrors: string[];
} {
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

  const rows: PlatenParsedRow[] = [];
  const seenSkus = new Map<string, number>();

  for (let i = 0; i < parseResult.data.length; i++) {
    if (i >= PLATEN_CSV_MAX_ROWS) {
      parseErrors.push(
        `File exceeds maximum of ${PLATEN_CSV_MAX_ROWS} rows. Only first ${PLATEN_CSV_MAX_ROWS} rows will be processed.`
      );
      break;
    }

    const rawRow = parseResult.data[i];
    const rowNumber = i + 2;

    const parsed = platenRowSchema.safeParse(rawRow);
    if (!parsed.success) {
      rows.push({
        rowNumber,
        raw: platenRowSchema.parse({}),
        hasBrand: false,
        hasPackage: false,
        hasItem: false,
        errors: [{ row: rowNumber, field: "row", message: "Invalid row format" }],
        warnings: [],
      });
      continue;
    }

    const row = parsed.data;
    const errors: PlatenValidationError[] = [];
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

/** Importable item rows: has SKU, no errors, not a duplicate. */
export function importableItemRows(rows: PlatenParsedRow[]): PlatenParsedRow[] {
  return rows.filter(
    (r) => r.hasItem && r.errors.length === 0 && r.duplicateOfRow === undefined
  );
}

/**
 * Same summary shape the import API preview returns for Platen CSV.
 * Evals use this so they grade against the real importer contract.
 */
export function previewPlatenCsv(csvContent: string) {
  const { rows, parseErrors } = parseAndValidateRows(csvContent);
  const allErrors: PlatenValidationError[] = [
    ...parseErrors.map((msg) => ({ row: 0, field: "parse", message: msg })),
    ...rows.flatMap((r) => r.errors),
  ];

  const uniqueBrands = new Set(
    rows.filter((r) => r.hasBrand).map((r) => r.raw.brand_name.trim().toLowerCase())
  ).size;
  const uniquePackages = new Set(
    rows
      .filter((r) => r.hasPackage && r.hasBrand)
      .map(
        (r) =>
          `${r.raw.brand_name.trim().toLowerCase()}|${r.raw.package_name.trim().toLowerCase()}`
      )
  ).size;
  const uniqueItems = new Set(
    rows.filter((r) => r.hasItem).map((r) => r.raw.item_sku.trim().toLowerCase())
  ).size;

  return {
    rows,
    parseErrors,
    errors: allErrors,
    canImport: allErrors.length === 0,
    summary: {
      totalRows: rows.length,
      uniqueBrands,
      uniquePackages,
      uniqueItems,
      errorCount: allErrors.length,
      warningCount: rows.filter((r) => r.warnings.length > 0).length,
      duplicateSkuRows: rows
        .filter((r) => r.duplicateOfRow !== undefined)
        .map((r) => r.rowNumber),
      skippedBreakdown: platenSkipBreakdown(rows, { includeErrors: true }),
    },
    items: importableItemRows(rows).map((r) => ({
      rowNumber: r.rowNumber,
      brand: r.raw.brand_name.trim(),
      package: r.raw.package_name.trim(),
      packageSize: r.raw.package_size.trim(),
      packageUnit: r.raw.package_unit.trim(),
      name: r.raw.item_name.trim(),
      sku: r.raw.item_sku.trim(),
      price: r.raw.item_price.trim(),
      upc: r.raw.item_upc.trim() || null,
      description: r.raw.item_description.trim() || null,
    })),
  };
}
