/**
 * Platen service layer — typed operations for agents, MCP, and a future CLI.
 * Domain logic lives here; transports (MCP/HTTP) stay thin.
 */

export { PlatenServiceError, isPlatenServiceError, toPlatenErrorBody } from "./errors";
export type { PlatenErrorBody, PlatenErrorCode } from "./errors";
export { requireAccountId } from "./account";
export { validateCatalogCsv } from "./validate-catalog";
export { importCatalogCsv } from "./import-catalog";
export { searchCatalog } from "./search-catalog";
export { createTagProject } from "./create-tag-project";
export {
  generateProjectPdf,
  resolveSafeOutputPath,
  type GeneratePdfDeps,
  type PdfGenerator,
} from "./generate-project-pdf";
export {
  createDrizzleStore,
  MemoryPlatenStore,
  performPlatenImportTx,
  type PlatenStore,
} from "./store";
export type * from "./types";

import type { PlatenStore } from "./store";
import { validateCatalogCsv } from "./validate-catalog";
import { importCatalogCsv } from "./import-catalog";
import { searchCatalog } from "./search-catalog";
import { createTagProject } from "./create-tag-project";
import {
  generateProjectPdf,
  type GeneratePdfDeps,
} from "./generate-project-pdf";
import type {
  ValidateCatalogCsvInput,
  ImportCatalogCsvInput,
  SearchCatalogInput,
  CreateTagProjectInput,
  GenerateProjectPdfInput,
} from "./types";

export interface PlatenService {
  validateCatalogCsv: typeof validateCatalogCsv;
  importCatalogCsv: (input: ImportCatalogCsvInput) => ReturnType<typeof importCatalogCsv>;
  searchCatalog: (input: SearchCatalogInput) => ReturnType<typeof searchCatalog>;
  createTagProject: (input: CreateTagProjectInput) => ReturnType<typeof createTagProject>;
  generateProjectPdf: (
    input: GenerateProjectPdfInput
  ) => ReturnType<typeof generateProjectPdf>;
  store: PlatenStore;
}

/**
 * Build a Platen service bound to a store.
 * Pass MemoryPlatenStore for tests/evals; createDrizzleStore() for production MCP/API.
 */
export function createPlatenService(
  store: PlatenStore,
  pdfDeps: GeneratePdfDeps = {}
): PlatenService {
  return {
    store,
    validateCatalogCsv: (input: ValidateCatalogCsvInput) => validateCatalogCsv(input),
    importCatalogCsv: (input) => importCatalogCsv(input, store),
    searchCatalog: (input) => searchCatalog(input, store),
    createTagProject: (input) => createTagProject(input, store),
    generateProjectPdf: (input) => generateProjectPdf(input, store, pdfDeps),
  };
}
