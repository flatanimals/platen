/**
 * MCP tool metadata — kept separate so evals can assert schemas without
 * booting the stdio transport.
 */
import { z } from "zod";

export const TOOL_NAMES = [
  "validate_catalog_csv",
  "import_catalog_csv",
  "search_catalog",
  "create_tag_project",
  "generate_project_pdf",
] as const;

export type ToolName = (typeof TOOL_NAMES)[number];

const accountId = z
  .string()
  .uuid()
  .describe("Tenant account UUID. Required for every DB-backed operation.");

export const toolInputSchemas = {
  validate_catalog_csv: {
    csvContent: z
      .string()
      .describe(
        "Raw Platen-format catalog CSV text (header + rows). Read-only; no database required."
      ),
  },
  import_catalog_csv: {
    accountId,
    csvContent: z.string().describe("Raw Platen-format catalog CSV text to import."),
    dryRun: z
      .boolean()
      .optional()
      .default(true)
      .describe(
        "When true (default), return a creates/updates/skips preview without mutating. Set false only after reviewing a dry-run."
      ),
    fileName: z
      .string()
      .optional()
      .describe("Optional original filename for import history."),
  },
  search_catalog: {
    accountId,
    query: z
      .string()
      .optional()
      .describe("Case-insensitive substring over name, SKU, UPC, brand, package."),
    types: z
      .array(z.enum(["brand", "package", "item"]))
      .optional()
      .describe("Entity types to include. Default: brand, package, and item."),
    brandId: z.string().uuid().optional().describe("Optional brand UUID filter."),
    packageId: z.string().uuid().optional().describe("Optional package UUID filter."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(200)
      .optional()
      .describe("Max hits to return (default 50, max 200)."),
    offset: z
      .number()
      .int()
      .min(0)
      .optional()
      .describe("Pagination offset (default 0)."),
  },
  create_tag_project: {
    accountId,
    name: z.string().min(1).describe("Project name for the tag sheet."),
    description: z.string().optional().describe("Optional project description."),
    items: z
      .array(
        z.object({
          itemId: z.string().uuid().describe("Catalog item UUID from this account."),
          quantity: z
            .number()
            .int()
            .min(1)
            .max(9999)
            .optional()
            .describe("Tag copies for this item (default 1)."),
        })
      )
      .min(1)
      .describe("Catalog items to attach. Cross-tenant or unknown ids error."),
  },
  generate_project_pdf: {
    accountId,
    projectId: z.string().uuid().describe("Project UUID from create_tag_project."),
    outputPath: z
      .string()
      .optional()
      .describe(
        "Optional .pdf path under the process temp dir or ./tmp/platen-pdfs. Default: temp file."
      ),
    templateId: z.string().optional().describe("Shelf template id (registry)."),
    themeId: z.string().optional().describe("Tag theme id (registry)."),
    colorPresetId: z.string().optional().describe("Color preset id (registry)."),
  },
} as const;

export const TOOL_DEFINITIONS: Array<{
  name: ToolName;
  description: string;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
}> = [
  {
    name: "validate_catalog_csv",
    description:
      "Parse and validate a Platen-format catalog CSV. Returns canImport, anomalies, and importable items. Read-only; no database connection required. Prefer this before import_catalog_csv.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "import_catalog_csv",
    description:
      "Tenant-scoped catalog CSV import. dryRun defaults to true and returns a creates/updates/skips preview without writing. Set dryRun false only after reviewing. Requires accountId. Refuses mutation when validation errors exist.",
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "search_catalog",
    description:
      "Tenant-scoped search/list over brands, packages, and items. Filter with query, types, brandId, packageId; paginate with limit/offset. Requires accountId.",
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
  {
    name: "create_tag_project",
    description:
      "Create a tag project for a tenant and attach catalog items with quantities. Requires accountId. Missing or cross-tenant itemIds return a structured TENANT_MISMATCH error with missingItemIds.",
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: false,
      openWorldHint: false,
    },
  },
  {
    name: "generate_project_pdf",
    description:
      "Generate a print-ready shelf-tag PDF for a tenant project using Platen's Playwright PDF pipeline. Requires accountId and projectId. Writes to a safe output path and returns path, byteSize, pageCount, and tagCount.",
    annotations: {
      readOnlyHint: false,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  },
];
