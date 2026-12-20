/**
 * Deterministic MCP / tool-use eval cases.
 * All cases run against an in-memory Platen store — no DB, no API keys.
 */

export const MESSY_DISTRIBUTOR_CSV = `manufacturer_name,brand_name,brand_description,package_name,package_size,package_unit,package_description,item_name,item_sku,item_price,item_upc,item_description
Valley Craft Brewing,Valley Craft,Regional craft,6/12oz Bottles,6,btl,,Pale Ale,VC-PA-6PK,9.99,400000100001,Flagship
Valley Craft Brewing,Valley Craft,,6/12oz Bottles,6,btl,,Pale Ale Dup,VC-PA-6PK,10.99,400000100018,Duplicate SKU loses
,,,6/12oz Cans,6,can,,Orphan,ORPH-1,8.99,400000100025,Package without brand
Oak & Iron,Oak & Iron,,6/12oz,6,btl,,Brown Ale,OI-BRN-6,,400000100155,Missing price
`;

export const CLEAN_CSV = `manufacturer_name,brand_name,brand_description,package_name,package_size,package_unit,package_description,item_name,item_sku,item_price,item_upc,item_description
Hop Haven LLC,Hop Haven,IPA specialists,12/12oz Cans,12,can,,Hazy IPA,HH-HAZY-12,16.49,400000100025,New England style
Hop Haven LLC,Hop Haven,,6/12oz Cans,6,can,,West Coast IPA,HH-WC-6,11.99,400000100032,Classic
`;

export type ToolUseCaseId =
  | "tool-schemas"
  | "validate-messy-csv"
  | "dry-run-safety"
  | "tenant-error-hints"
  | "multi-step-flow";

export interface ToolUseCase {
  id: ToolUseCaseId;
  name: string;
  description: string;
}

export const TOOL_USE_CASES: ToolUseCase[] = [
  {
    id: "tool-schemas",
    name: "Tool listing & schema completeness",
    description: "All five tools are registered with descriptions and input schemas.",
  },
  {
    id: "validate-messy-csv",
    name: "validate_catalog_csv on messy distributor CSV",
    description: "Detects missing price, package-without-brand, and duplicate SKU anomalies.",
  },
  {
    id: "dry-run-safety",
    name: "import_catalog_csv dryRun default",
    description: "Default dryRun previews creates without mutating the store.",
  },
  {
    id: "tenant-error-hints",
    name: "Tenant scoping structured errors",
    description: "Missing accountId and cross-tenant itemIds return code/field/hint.",
  },
  {
    id: "multi-step-flow",
    name: "Multi-step tool flow",
    description: "validate → import → search → create project → generate PDF (stubbed).",
  },
];
