/**
 * Shopify CSV Import Parser
 *
 * Parses standard Shopify Admin → Products → Export CSV files and maps them
 * to Platen's catalog model (brands → packages → items).
 *
 * Supports both current Shopify export headers (URL handle, SKU, Barcodes, Price)
 * and legacy headers (Handle, Variant SKU, Variant Barcode, Variant Price).
 *
 * Mapping rules (from PRD §4 and field map §3):
 * - Vendor → brand (blank → "Unbranded")
 * - Option values → package (Default Title → no package)
 * - One item per variant
 * - SKU → sku (blank: hidden key from barcode, then handle+options; skuGenerated=true)
 * - Upsert key order: SKU, barcode, handle+options
 */

import Papa from "papaparse";
import { parsePrice } from "./price";
import { buildSkipBreakdown, type SkipBreakdown } from "./import-skips";

const HEADER_ALIASES: Record<string, string[]> = {
  handle: ["url handle", "handle"],
  title: ["title"],
  vendor: ["vendor"],
  status: ["status"],
  option1_name: ["option1 name"],
  option1_value: ["option1 value"],
  option2_name: ["option2 name"],
  option2_value: ["option2 value"],
  option3_name: ["option3 name"],
  option3_value: ["option3 value"],
  sku: ["sku", "variant sku"],
  // "Barcode" is canonical; "Barcodes" (Shopify's current export) and the
  // legacy "Variant Barcode" are aliases. A file with more than one of them
  // is refused (#52, Meridian; mapping §2).
  barcode: ["barcode", "barcodes", "variant barcode"],
  price: ["price", "variant price"],
  compare_at_price: ["compare-at price", "variant compare at price"],
  gift_card: ["gift card"],
  image_src: ["product image url", "image src"],
  variant_image: ["variant image url", "variant image"],
};

export interface NormalizedRow {
  handle: string;
  title: string;
  vendor: string;
  status: string;
  option1_name: string;
  option1_value: string;
  option2_name: string;
  option2_value: string;
  option3_name: string;
  option3_value: string;
  sku: string;
  barcode: string;
  price: string;
  compare_at_price: string;
  gift_card: string;
  image_src: string;
  variant_image: string;
}

export interface ParsedShopifyProduct {
  handle: string;
  title: string;
  vendor: string;
  status: "active" | "draft" | "archived";
  variants: ParsedShopifyVariant[];
}

export interface ParsedShopifyVariant {
  rowNumber: number;
  sku: string;
  skuGenerated: boolean;
  skuSource: "sku" | "barcode" | "generated";
  optionValues: string[];
  price: string;
  compareAtPrice: string | null;
  barcode: string | null;
  externalId: string;
  warnings: string[];
}

export interface ShopifyMappedItem {
  name: string;
  sku: string;
  skuGenerated: boolean;
  skuSource: "sku" | "barcode" | "generated";
  price: string;
  compareAtPrice: string | null;
  upc: string | null;
  externalId: string;
  packageName: string | null;
  brandName: string;
  sourceRowNumber: number;
  status: "active" | "draft" | "archived";
  warnings: string[];
}

export interface ShopifyParseResult {
  products: ParsedShopifyProduct[];
  items: ShopifyMappedItem[];
  parseErrors: string[];
  warnings: ShopifyWarning[];
  skipped: SkippedRow[];
  flagged: FlaggedRow[];
  /** File-level header problems, e.g. two barcode columns (#52). Any entry blocks the import. */
  headerErrors: string[];
  /** Rows rejected by validation. Any entry blocks the import (#48). */
  invalid: InvalidRow[];
  detectedFormat: "current" | "legacy";
}

export interface InvalidRow {
  rowNumber: number;
  field: "price";
  value: string;
  message: string;
  handle: string;
}

export interface ShopifyWarning {
  rowNumber: number;
  message: string;
}

export interface SkippedRow {
  rowNumber: number;
  reason: "draft" | "archived" | "no_price" | "gift_card" | "image_only" | "duplicate_sku" | "no_handle" | "no_parent";
  handle: string;
  title?: string;
  /** duplicate_sku only: the SKU and the row of its first occurrence, which wins. */
  sku?: string;
  duplicateOfRow?: number;
}

export interface FlaggedRow {
  rowNumber: number;
  reason: "no_sku" | "no_barcode" | "odd_barcode";
  handle: string;
  sku?: string;
}

const DEFAULT_BRAND = "Unbranded";

function normalizeHeader(header: string): string {
  return header.toLowerCase().trim();
}

/** Fields where a file with more than one alias column is refused (#52). */
const REFUSE_MULTIPLE_ALIASES = new Set(["barcode"]);

export function buildHeaderMap(headers: string[]): { headerMap: Map<string, string>; headerErrors: string[] } {
  const headerMap = new Map<string, string>();
  const headerErrors: string[] = [];
  const normalizedHeaders = headers.map(normalizeHeader);

  for (const [canonical, aliases] of Object.entries(HEADER_ALIASES)) {
    const present = aliases
      .map((alias) => normalizedHeaders.indexOf(alias))
      .filter((idx) => idx !== -1)
      .map((idx) => headers[idx]);
    if (present.length === 0) continue;
    headerMap.set(canonical, present[0]);
    if (present.length > 1 && REFUSE_MULTIPLE_ALIASES.has(canonical)) {
      const columns = present.map((h) => `"${h}"`).join(", ");
      headerErrors.push(
        `File has more than one barcode column (${columns}). Keep one barcode column and upload again.`
      );
    }
  }

  return { headerMap, headerErrors };
}

function getValue(row: Record<string, string>, headerMap: Map<string, string>, field: string): string {
  const header = headerMap.get(field);
  if (!header) return "";
  return (row[header] || "").trim();
}

/**
 * Detects if CSV content is in Shopify export format by checking for key columns.
 * Supports both current (URL handle, SKU, Barcodes, Price) and legacy headers.
 */
export function isShopifyFormat(csvContent: string): boolean {
  const firstLine = csvContent.split("\n")[0];
  const columns = normalizeHeader(firstLine);

  const currentFormatCols = ["url handle", "sku", "barcodes", "price"];
  const legacyFormatCols = ["handle", "variant sku", "variant price", "variant barcode"];

  const currentMatches = currentFormatCols.filter((col) => columns.includes(col)).length;
  const legacyMatches = legacyFormatCols.filter((col) => columns.includes(col)).length;

  return currentMatches >= 3 || legacyMatches >= 3;
}

/**
 * Detects which header format is used
 */
export function detectFormat(csvContent: string): "current" | "legacy" {
  const firstLine = csvContent.split("\n")[0];
  const columns = normalizeHeader(firstLine);

  if (columns.includes("url handle") || (columns.includes("sku") && !columns.includes("variant sku"))) {
    return "current";
  }
  return "legacy";
}

/**
 * Generates a stable fallback identifier from handle and option values
 */
export function generateFallbackKey(handle: string, optionValues: string[]): string {
  const cleanHandle = handle
    .replace(/[^a-zA-Z0-9]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 20)
    .toUpperCase();

  const filtered = optionValues.filter((v) => v && v !== "Default Title");
  if (filtered.length === 0) {
    return `${cleanHandle}-DEFAULT`;
  }

  const optionPart = filtered
    .map((v) =>
      v
        .replace(/[^a-zA-Z0-9]/g, "")
        .slice(0, 8)
        .toUpperCase()
    )
    .join("-");

  return `${cleanHandle}-${optionPart}`.slice(0, 50);
}

/**
 * Generates external_id from handle and option values for stable re-import
 */
export function generateExternalId(handle: string, optionValues: string[]): string {
  const filtered = optionValues.filter((v) => v && v !== "Default Title");
  if (filtered.length === 0) {
    return `shopify:${handle}`;
  }
  return `shopify:${handle}:${filtered.join(":")}`;
}

/**
 * Builds item name from product title and option values.
 * Appends option values only when they are not "Default Title".
 */
export function buildItemName(title: string, optionValues: string[]): string {
  const filtered = optionValues.filter((v) => v && v !== "Default Title");
  if (filtered.length === 0) {
    return title;
  }
  return `${title} - ${filtered.join(" / ")}`;
}

/**
 * Builds package name from option values.
 * Returns null if all options are empty or "Default Title" (no package).
 */
export function buildPackageName(optionValues: string[]): string | null {
  const filtered = optionValues.filter((v) => v && v !== "Default Title");
  if (filtered.length === 0) {
    return null;
  }
  return filtered.join(" / ");
}

/**
 * Package an imported item is linked to in the database.
 *
 * Items reach their brand only through a package (items.packageId →
 * packages.brandId), so a variant with no package of its own (options are
 * "Default Title") is linked to a brand-level default package
 * (`isDefault: true`, named after the brand). Without it the Vendor is dropped
 * and the item shows no brand (#44). The default package is never displayed.
 */
export function resolvePackageLink(
  brandName: string,
  packageName: string | null | undefined
): { name: string; isDefault: boolean } {
  const pkg = (packageName || "").trim();
  if (pkg) return { name: pkg, isDefault: false };
  return { name: brandName.trim() || DEFAULT_BRAND, isDefault: true };
}

/**
 * Parse status field from Shopify export
 */
function parseStatus(status: string | undefined): "active" | "draft" | "archived" {
  const normalized = (status || "").toLowerCase().trim();
  if (normalized === "draft") return "draft";
  if (normalized === "archived") return "archived";
  return "active";
}

export interface ParsedBarcode {
  /** Normalized digits to store in items.upc, or null. */
  value: string | null;
  /** True when the cell had content but nothing usable as a barcode (#52). */
  flagged: boolean;
  /** Why a flagged value was not used, for the preview. */
  message?: string;
  /** Set when the stored value was repaired, e.g. a restored leading zero. */
  note?: string;
}

const SCIENTIFIC_NOTATION = /^[+-]?\d+(\.\d+)?e[+-]?\d+$/i;

/** GS1 check digit (UPC-A, EAN-13, GTIN-14 all use the same rule). */
function hasValidGs1CheckDigit(digits: string): boolean {
  let sum = 0;
  for (let i = digits.length - 2, weight = 3; i >= 0; i--, weight = weight === 3 ? 1 : 3) {
    sum += Number(digits[i]) * weight;
  }
  return (10 - (sum % 10)) % 10 === Number(digits[digits.length - 1]);
}

/**
 * Cleans one barcode value the way spreadsheets mangle them (#52):
 * a leading apostrophe (Excel's "keep as text" marker) is dropped, and
 * spaces or dashes between digits are removed ("0 12345 67890 5",
 * "012-345-678905"). Leading zeros are kept because values stay strings.
 * Returns null when the result is not all digits.
 */
function normalizeBarcodeDigits(raw: string): string | null {
  const value = raw.trim().replace(/^'+/, "").trim();
  if (/^\d[\d -]*\d$|^\d$/.test(value)) {
    return value.replace(/[ -]/g, "");
  }
  return null;
}

/**
 * Parses the Barcodes field which can contain multiple typed barcodes.
 * Format: "upc:123456789012;gtin:456;internal" or just "123456789012"
 * Returns the first UPC, then first GTIN, then first all-digit value.
 *
 * Values are normalized first (see normalizeBarcodeDigits). An 11-digit
 * value whose zero-padded form is a valid UPC-A is a UPC that lost its
 * leading zero in a spreadsheet; the zero is restored and noted. A value
 * in scientific notation (8.5E+11) has already lost digits and is flagged,
 * never stored. Anything else with no usable value is flagged as odd.
 */
export function parseBarcode(barcodeField: string): ParsedBarcode {
  if (!barcodeField || !barcodeField.trim()) {
    return { value: null, flagged: false };
  }

  const parts = barcodeField.split(";").map((p) => p.trim()).filter(Boolean);

  let upcValue: string | null = null;
  let gtinValue: string | null = null;
  let untypedDigitValue: string | null = null;
  let scientific: string | null = null;

  for (const part of parts) {
    const unescaped = part.replace(/\\;/g, ";").replace(/\\:/g, ":");
    const lower = unescaped.replace(/^'+/, "").toLowerCase();

    if (lower.startsWith("upc:")) {
      if (!upcValue) {
        const raw = unescaped.replace(/^'+/, "").slice(4).trim();
        upcValue = normalizeBarcodeDigits(raw) ?? (SCIENTIFIC_NOTATION.test(raw) ? null : raw || null);
        if (!upcValue && SCIENTIFIC_NOTATION.test(raw)) scientific ??= raw;
      }
    } else if (lower.startsWith("gtin:")) {
      if (!gtinValue) {
        const raw = unescaped.replace(/^'+/, "").slice(5).trim();
        gtinValue = normalizeBarcodeDigits(raw) ?? (SCIENTIFIC_NOTATION.test(raw) ? null : raw || null);
        if (!gtinValue && SCIENTIFIC_NOTATION.test(raw)) scientific ??= raw;
      }
    } else {
      const digits = normalizeBarcodeDigits(unescaped);
      if (digits) {
        untypedDigitValue ??= digits;
      } else if (SCIENTIFIC_NOTATION.test(unescaped.replace(/^'+/, ""))) {
        scientific ??= unescaped.replace(/^'+/, "");
      }
    }
  }

  let value = upcValue || gtinValue || untypedDigitValue;
  if (!value) {
    const message = scientific
      ? `Barcode "${scientific}" is in scientific notation, so its digits were lost in a spreadsheet. Imported without a barcode; re-export with the barcode column formatted as text.`
      : `Barcode "${barcodeField.trim()}" is not a UPC/GTIN. Imported without a barcode.`;
    return { value: null, flagged: true, message };
  }

  if (/^\d{11}$/.test(value) && hasValidGs1CheckDigit(`0${value}`)) {
    const restored = `0${value}`;
    const note = `Barcode "${value}" had lost its leading zero; stored as "${restored}".`;
    value = restored;
    return { value, flagged: false, note };
  }

  return { value, flagged: false };
}

/**
 * Checks if a row is an image-only row (no variant data).
 * Image-only rows have a handle but no Title (continuation row), no price, no SKU, no barcode,
 * and typically have an image URL. They exist only to add additional product images.
 */
function isImageOnlyRow(row: NormalizedRow, isFirstRowForHandle: boolean): boolean {
  if (isFirstRowForHandle) {
    return false;
  }

  const hasNoPrice = !row.price;
  const hasNoSku = !row.sku;
  const hasNoBarcode = !row.barcode;
  const hasNoOptions = !row.option1_value && !row.option2_value && !row.option3_value;

  return hasNoPrice && hasNoSku && hasNoBarcode && hasNoOptions;
}

/**
 * Main parser: takes Shopify CSV content and returns structured data
 */
export function parseShopifyCsv(csvContent: string): ShopifyParseResult {
  const result: ShopifyParseResult = {
    products: [],
    items: [],
    parseErrors: [],
    warnings: [],
    skipped: [],
    flagged: [],
    invalid: [],
    headerErrors: [],
    detectedFormat: detectFormat(csvContent),
  };

  const parseResult = Papa.parse<Record<string, string>>(csvContent, {
    header: true,
    skipEmptyLines: true,
  });

  if (parseResult.errors.length > 0) {
    parseResult.errors.forEach((err) => {
      result.parseErrors.push(`Row ${err.row}: ${err.message}`);
    });
  }

  if (parseResult.data.length === 0) {
    result.parseErrors.push("No data rows found in CSV");
    return result;
  }

  const headers = parseResult.meta.fields || [];
  const { headerMap, headerErrors } = buildHeaderMap(headers);
  result.headerErrors = headerErrors;

  const productMap = new Map<string, ParsedShopifyProduct>();
  let currentProduct: ParsedShopifyProduct | null = null;
  let currentVendor = "";
  let currentStatus: "active" | "draft" | "archived" = "active";
  const seenSkus = new Map<string, number>();

  for (let i = 0; i < parseResult.data.length; i++) {
    const rawRow = parseResult.data[i];
    const rowNumber = i + 2;

    const row: NormalizedRow = {
      handle: getValue(rawRow, headerMap, "handle"),
      title: getValue(rawRow, headerMap, "title"),
      vendor: getValue(rawRow, headerMap, "vendor"),
      status: getValue(rawRow, headerMap, "status"),
      option1_name: getValue(rawRow, headerMap, "option1_name"),
      option1_value: getValue(rawRow, headerMap, "option1_value"),
      option2_name: getValue(rawRow, headerMap, "option2_name"),
      option2_value: getValue(rawRow, headerMap, "option2_value"),
      option3_name: getValue(rawRow, headerMap, "option3_name"),
      option3_value: getValue(rawRow, headerMap, "option3_value"),
      sku: getValue(rawRow, headerMap, "sku"),
      barcode: getValue(rawRow, headerMap, "barcode"),
      price: getValue(rawRow, headerMap, "price"),
      compare_at_price: getValue(rawRow, headerMap, "compare_at_price"),
      gift_card: getValue(rawRow, headerMap, "gift_card"),
      image_src: getValue(rawRow, headerMap, "image_src"),
      variant_image: getValue(rawRow, headerMap, "variant_image"),
    };

    if (!row.handle) {
      result.warnings.push({ rowNumber, message: "Empty handle - row skipped" });
      result.skipped.push({ rowNumber, reason: "no_handle", handle: "" });
      continue;
    }

    const isFirstRowForHandle = !!row.title;

    if (isFirstRowForHandle) {
      currentVendor = row.vendor;
      currentStatus = parseStatus(row.status);

      currentProduct = {
        handle: row.handle,
        title: row.title,
        vendor: currentVendor || DEFAULT_BRAND,
        status: currentStatus,
        variants: [],
      };
      productMap.set(row.handle, currentProduct);
    } else {
      currentProduct = productMap.get(row.handle) || null;
      if (!currentProduct) {
        result.warnings.push({
          rowNumber,
          message: `No parent product found for handle "${row.handle}" - row skipped`,
        });
        result.skipped.push({ rowNumber, reason: "no_parent", handle: row.handle });
        continue;
      }
    }

    if (isImageOnlyRow(row, isFirstRowForHandle)) {
      result.skipped.push({
        rowNumber,
        reason: "image_only",
        handle: row.handle,
        title: currentProduct.title,
      });
      continue;
    }

    if (row.gift_card && row.gift_card.toLowerCase() === "true") {
      result.skipped.push({
        rowNumber,
        reason: "gift_card",
        handle: row.handle,
        title: currentProduct.title,
      });
      continue;
    }

    if (currentProduct.status === "draft") {
      result.skipped.push({
        rowNumber,
        reason: "draft",
        handle: row.handle,
        title: currentProduct.title,
      });
      continue;
    }

    if (currentProduct.status === "archived") {
      result.skipped.push({
        rowNumber,
        reason: "archived",
        handle: row.handle,
        title: currentProduct.title,
      });
      continue;
    }

    // Same parser as the import writes with (#48). Blank → skipped as
    // "no price" (never $0.00); anything else that isn't money → rejected.
    const price = parsePrice(row.price);
    if (!price.ok) {
      if (price.reason === "blank") {
        result.skipped.push({
          rowNumber,
          reason: "no_price",
          handle: row.handle,
          title: currentProduct.title,
        });
      } else {
        result.invalid.push({
          rowNumber,
          field: "price",
          value: row.price,
          message: price.message,
          handle: row.handle,
        });
      }
      continue;
    }

    // Compare-at is stored, never rendered, and must never block the import
    // (PRD §4): a value that isn't money is dropped with a warning.
    const variantWarnings: string[] = [];
    let compareAtPrice: string | null = null;
    if (row.compare_at_price) {
      const compareAt = parsePrice(row.compare_at_price);
      if (compareAt.ok) {
        compareAtPrice = compareAt.value;
      } else {
        variantWarnings.push(`Compare-at price ignored: ${compareAt.message}`);
      }
    }

    const optionValues = [row.option1_value, row.option2_value, row.option3_value];

    const barcode = parseBarcode(row.barcode);
    const { value: parsedBarcode, flagged: barcodeFlag } = barcode;
    if (barcode.message) variantWarnings.push(barcode.message);
    if (barcode.note) variantWarnings.push(barcode.note);

    let sku = row.sku;
    let skuGenerated = false;
    let skuSource: "sku" | "barcode" | "generated" = "sku";

    if (!sku) {
      if (parsedBarcode) {
        // #51: the barcode becomes a hidden internal key only. It is stored
        // as items.upc for matching and is never shown or printed as the SKU.
        sku = parsedBarcode;
        skuGenerated = true;
        skuSource = "barcode";
      } else {
        sku = generateFallbackKey(row.handle, optionValues);
        skuGenerated = true;
        skuSource = "generated";
      }
    }

    // Duplicate SKU inside one file (#47, mapping §5): the first occurrence
    // wins; later rows are skipped and reported, never merged or overwritten.
    // Matched case-insensitively, like the import's upsert key.
    const skuKey = sku.toLowerCase();
    const firstRowForSku = seenSkus.get(skuKey);
    if (firstRowForSku !== undefined) {
      result.skipped.push({
        rowNumber,
        reason: "duplicate_sku",
        handle: row.handle,
        title: currentProduct.title,
        sku,
        duplicateOfRow: firstRowForSku,
      });
      continue;
    }
    seenSkus.set(skuKey, rowNumber);

    if (skuSource !== "sku") {
      result.flagged.push({
        rowNumber,
        reason: "no_sku",
        handle: row.handle,
      });
    }

    // Odd before blank (#52): a cell with content that isn't a barcode is
    // "odd", not "no barcode".
    if (barcodeFlag) {
      result.flagged.push({
        rowNumber,
        reason: "odd_barcode",
        handle: row.handle,
        sku,
      });
    } else if (!parsedBarcode) {
      result.flagged.push({
        rowNumber,
        reason: "no_barcode",
        handle: row.handle,
        sku,
      });
    }

    currentProduct.variants.push({
      rowNumber,
      sku,
      skuGenerated,
      skuSource,
      optionValues,
      price: price.value,
      compareAtPrice,
      barcode: parsedBarcode,
      externalId: generateExternalId(row.handle, optionValues),
      warnings: variantWarnings,
    });
  }

  result.products = Array.from(productMap.values()).filter((p) => p.variants.length > 0);

  for (const product of result.products) {
    const brandName = product.vendor || DEFAULT_BRAND;
    const packageName = buildPackageName(product.variants[0]?.optionValues || []);

    for (const variant of product.variants) {
      const itemWarnings: string[] = [...variant.warnings];
      if (variant.skuGenerated) {
        itemWarnings.push("SKU was auto-generated");
      }

      result.items.push({
        name: buildItemName(product.title, variant.optionValues),
        sku: variant.sku,
        skuGenerated: variant.skuGenerated,
        skuSource: variant.skuSource,
        price: variant.price,
        compareAtPrice: variant.compareAtPrice,
        upc: variant.barcode,
        externalId: variant.externalId,
        packageName: buildPackageName(variant.optionValues),
        brandName,
        sourceRowNumber: variant.rowNumber,
        status: product.status,
        warnings: itemWarnings,
      });
    }
  }

  return result;
}

export interface ShopifyImportSummary {
  totalProducts: number;
  totalVariants: number;
  uniqueBrands: number;
  skippedCount: number;
  skippedByReason: {
    draft: number;
    archived: number;
    no_price: number;
    gift_card: number;
    image_only: number;
    duplicate_sku: number;
    no_handle: number;
    no_parent: number;
  };
  flaggedCount: number;
  flaggedByReason: {
    no_sku: number;
    no_barcode: number;
    odd_barcode: number;
  };
}

export function computeSummary(result: ShopifyParseResult): ShopifyImportSummary {
  const brands = new Set(result.items.map((i) => i.brandName.toLowerCase()));

  const skippedByReason = {
    draft: 0,
    archived: 0,
    no_price: 0,
    gift_card: 0,
    image_only: 0,
    duplicate_sku: 0,
    no_handle: 0,
    no_parent: 0,
  };
  for (const s of result.skipped) {
    skippedByReason[s.reason]++;
  }

  const flaggedByReason = {
    no_sku: 0,
    no_barcode: 0,
    odd_barcode: 0,
  };
  for (const f of result.flagged) {
    flaggedByReason[f.reason]++;
  }

  return {
    totalProducts: result.products.length,
    totalVariants: result.items.length,
    uniqueBrands: brands.size,
    skippedCount: result.skipped.length,
    skippedByReason,
    flaggedCount: result.flagged.length,
    flaggedByReason,
  };
}

export interface PlatenImportRow {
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

export interface ShopifyToPlatenResult {
  rows: PlatenImportRow[];
  summary: ShopifyImportSummary;
  skipped: SkippedRow[];
  flagged: FlaggedRow[];
  detectedFormat: "current" | "legacy";
}

export function transformShopifyToPlaten(parseResult: ShopifyParseResult): ShopifyToPlatenResult {
  const rows: PlatenImportRow[] = [];

  for (const item of parseResult.items) {
    rows.push({
      brand_name: item.brandName,
      package_name: item.packageName || "",
      item_name: item.name,
      item_sku: item.sku,
      item_sku_generated: item.skuGenerated,
      item_price: item.price,
      item_compare_at_price: item.compareAtPrice || "",
      item_upc: item.upc || "",
      item_external_id: item.externalId,
    });
  }

  return {
    rows,
    summary: computeSummary(parseResult),
    skipped: parseResult.skipped,
    flagged: parseResult.flagged,
    detectedFormat: parseResult.detectedFormat,
  };
}

/**
 * Skipped-rows breakdown (#53). The preview passes `includeInvalid` so rows
 * the price parser rejected show as "error"; an import never has any (it is
 * refused instead), so the result omits them.
 */
export function shopifySkipBreakdown(result: ShopifyParseResult, opts: { includeInvalid?: boolean } = {}): SkipBreakdown {
  return buildSkipBreakdown([
    ...result.skipped.map((s) => ({ rowNumber: s.rowNumber, reason: s.reason })),
    ...(opts.includeInvalid ? result.invalid.map((r) => ({ rowNumber: r.rowNumber, reason: "error" as const })) : []),
  ]);
}
