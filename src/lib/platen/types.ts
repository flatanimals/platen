import type { PlatenValidationError } from "@/lib/platen-csv";
import type { SkipBreakdown } from "@/lib/import-skips";

export interface ValidateCatalogCsvInput {
  /** Raw CSV text (Platen format). */
  csvContent: string;
}

export interface ValidateCatalogCsvResult {
  canImport: boolean;
  summary: {
    totalRows: number;
    uniqueBrands: number;
    uniquePackages: number;
    uniqueItems: number;
    errorCount: number;
    warningCount: number;
    duplicateSkuRows: number[];
    skippedBreakdown: SkipBreakdown;
  };
  errors: PlatenValidationError[];
  anomalies: Array<{
    row: number;
    field?: string;
    kind: "error" | "warning" | "duplicate_sku" | "parse";
    message: string;
  }>;
  items: Array<{
    rowNumber: number;
    brand: string;
    package: string;
    name: string;
    sku: string;
    price: string;
    upc: string | null;
  }>;
}

export interface ImportCatalogCsvInput {
  accountId: string;
  csvContent: string;
  /**
   * When true (default), return a structured preview and do not mutate.
   * Set false only after reviewing a dry-run preview.
   */
  dryRun?: boolean;
  fileName?: string;
}

export interface ImportMutationCounts {
  brands: { created: number; updated: number };
  packages: { created: number; updated: number };
  items: { created: number; updated: number; pricesChanged: number; skipped: number };
}

export interface ImportCatalogCsvResult {
  dryRun: boolean;
  canImport: boolean;
  mutated: boolean;
  preview: ImportMutationCounts;
  skips: {
    duplicateSkuRows: number[];
    emptyRows: number;
    errorRows: number;
    skippedBreakdown: SkipBreakdown;
  };
  anomalies: ValidateCatalogCsvResult["anomalies"];
  errors: PlatenValidationError[];
  /** Present after a successful non-dry-run import when there is something to review. */
  importId?: string;
  totalRows: number;
}

export type CatalogEntityType = "brand" | "package" | "item";

export interface SearchCatalogInput {
  accountId: string;
  /** Case-insensitive substring match across name/SKU/UPC/manufacturer. */
  query?: string;
  /** Limit which entity types are returned. Default: all. */
  types?: CatalogEntityType[];
  brandId?: string;
  packageId?: string;
  limit?: number;
  offset?: number;
}

export interface SearchCatalogHit {
  type: CatalogEntityType;
  id: string;
  name: string;
  sku?: string;
  upc?: string | null;
  price?: string;
  brandId?: string;
  brandName?: string;
  packageId?: string;
  packageName?: string;
  manufacturerName?: string | null;
}

export interface SearchCatalogResult {
  hits: SearchCatalogHit[];
  total: number;
  limit: number;
  offset: number;
}

export interface CreateTagProjectItem {
  itemId: string;
  quantity?: number;
}

export interface CreateTagProjectInput {
  accountId: string;
  name: string;
  description?: string;
  items: CreateTagProjectItem[];
}

export interface CreateTagProjectResult {
  project: {
    id: string;
    accountId: string;
    name: string;
    description: string | null;
  };
  projectItems: Array<{
    id: string;
    itemId: string;
    quantity: string;
  }>;
  addedCount: number;
}

export interface GenerateProjectPdfInput {
  accountId: string;
  projectId: string;
  /** Optional absolute/relative path; must resolve under a safe output root. */
  outputPath?: string;
  templateId?: string;
  themeId?: string;
  colorPresetId?: string;
}

export interface GenerateProjectPdfResult {
  projectId: string;
  projectName: string;
  outputPath: string;
  byteSize: number;
  pageCount: number;
  tagCount: number;
  templateId: string;
  themeId: string;
}
