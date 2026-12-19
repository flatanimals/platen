/**
 * Shared types for the starter catalog-import eval harness.
 */

export interface ExpectedItem {
  sku: string;
  name?: string;
  price?: string;
  brand?: string;
  package?: string;
  upc?: string | null;
}

export interface CaseExpectation {
  /** Whether the importer should accept the whole file (canImport). */
  canImport: boolean;
  /** Exact SKUs that must be importable (order-insensitive). No extras. */
  skus?: string[];
  /** Per-SKU field checks for importable rows. */
  items?: ExpectedItem[];
  /** CSV row numbers (1-indexed header = 1) expected as duplicate_sku skips. */
  duplicateSkuRows?: number[];
  /** Error field names that must appear at least once (e.g. "item_price"). */
  errorFields?: string[];
  /** Minimum error count when canImport is false. */
  minErrors?: number;
}

export type DeterministicCheck =
  | "schema"
  | "sku_fidelity"
  | "prices"
  | "duplicates"
  | "errors"
  | "upc"
  | "packages";

export interface EvalCase {
  id: string;
  name: string;
  description: string;
  /** Synthetic Platen-format CSV body (header + rows). */
  csv: string;
  expected: CaseExpectation;
  /** Which deterministic graders to run. Defaults to all applicable. */
  checks?: DeterministicCheck[];
  /** Soft shelf-tag name rubric (offline heuristics; optional LLM). */
  rubricShelfName?: boolean;
}

export interface CheckResult {
  check: string;
  pass: boolean;
  detail: string;
}

export interface CaseResult {
  id: string;
  name: string;
  pass: boolean;
  checks: CheckResult[];
}

export interface EvalReport {
  passed: number;
  failed: number;
  total: number;
  score: number;
  cases: CaseResult[];
  llmJudge: "skipped" | "ran" | "unavailable";
}
