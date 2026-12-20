import { requireAccountId } from "./account";
import { PlatenServiceError } from "./errors";
import { planCatalogImport } from "./import-plan";
import { validateCatalogCsv } from "./validate-catalog";
import type { PlatenStore } from "./store";
import type { ImportCatalogCsvInput, ImportCatalogCsvResult } from "./types";

export async function importCatalogCsv(
  input: ImportCatalogCsvInput,
  store: PlatenStore
): Promise<ImportCatalogCsvResult> {
  const accountId = requireAccountId(input.accountId);
  const dryRun = input.dryRun !== false; // default true

  if (input.csvContent === undefined || input.csvContent === null || input.csvContent === "") {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "csvContent",
      message: "csvContent is required",
      hint: "Pass the raw CSV text. Prefer validate_catalog_csv first for a read-only check.",
    });
  }

  await store.ensureAccount(accountId);

  const validation = validateCatalogCsv({ csvContent: input.csvContent });
  const [brands, packages, items] = await Promise.all([
    store.listBrands(accountId),
    store.listPackages(accountId),
    store.listItems(accountId),
  ]);

  const plan = planCatalogImport(input.csvContent, { brands, packages, items });

  const base: ImportCatalogCsvResult = {
    dryRun,
    canImport: plan.canImport,
    mutated: false,
    preview: plan.preview,
    skips: {
      duplicateSkuRows: plan.duplicateSkuRows,
      emptyRows: plan.emptyRows,
      errorRows: plan.errorRows,
      skippedBreakdown: plan.skippedBreakdown,
    },
    anomalies: validation.anomalies,
    errors: plan.errors,
    totalRows: plan.rows.length,
  };

  if (dryRun) {
    return base;
  }

  if (!plan.canImport) {
    throw new PlatenServiceError({
      code: "IMPORT_BLOCKED",
      message: "CSV has validation errors; refusing to import",
      hint: "Fix the errors from validate_catalog_csv / this preview, then retry with dryRun: true before dryRun: false.",
      details: { errors: plan.errors, errorCount: plan.errors.length },
    });
  }

  const applied = await store.applyPlatenImport(accountId, plan.rows, input.fileName);
  return {
    ...base,
    dryRun: false,
    mutated: true,
    preview: applied.counts,
    importId: applied.importId,
  };
}
