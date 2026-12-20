import { previewPlatenCsv } from "@/lib/platen-csv";
import { PlatenServiceError } from "./errors";
import type { ValidateCatalogCsvInput, ValidateCatalogCsvResult } from "./types";

/**
 * Read-only Platen CSV parse + anomaly report.
 * Does not require a database connection.
 */
export function validateCatalogCsv(
  input: ValidateCatalogCsvInput
): ValidateCatalogCsvResult {
  if (input.csvContent === undefined || input.csvContent === null) {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "csvContent",
      message: "csvContent is required",
      hint: "Pass the raw CSV text (including header row).",
    });
  }
  if (typeof input.csvContent !== "string") {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "csvContent",
      message: "csvContent must be a string",
      hint: "Read the file as UTF-8 text before calling this tool.",
    });
  }
  if (input.csvContent.trim().length === 0) {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "csvContent",
      message: "csvContent is empty",
      hint: "Provide a Platen-format CSV with a header row and at least one data row.",
    });
  }

  const preview = previewPlatenCsv(input.csvContent);
  const anomalies: ValidateCatalogCsvResult["anomalies"] = [];

  for (const err of preview.errors) {
    anomalies.push({
      row: err.row,
      field: err.field,
      kind: err.field === "parse" ? "parse" : "error",
      message: err.message,
    });
  }
  for (const row of preview.rows) {
    if (row.duplicateOfRow !== undefined) {
      anomalies.push({
        row: row.rowNumber,
        field: "item_sku",
        kind: "duplicate_sku",
        message: `Duplicate SKU of row ${row.duplicateOfRow}`,
      });
    }
    for (const warning of row.warnings) {
      if (row.duplicateOfRow !== undefined && warning.startsWith("Duplicate SKU")) continue;
      anomalies.push({
        row: row.rowNumber,
        kind: "warning",
        message: warning,
      });
    }
  }

  return {
    canImport: preview.canImport,
    summary: preview.summary,
    errors: preview.errors,
    anomalies,
    items: preview.items.map((item) => ({
      rowNumber: item.rowNumber,
      brand: item.brand,
      package: item.package,
      name: item.name,
      sku: item.sku,
      price: item.price,
      upc: item.upc,
    })),
  };
}
