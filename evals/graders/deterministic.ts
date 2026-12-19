/**
 * Deterministic code graders — fast, binary, no network.
 * Grade against previewPlatenCsv() (the real Platen importer parser).
 */

import { previewPlatenCsv } from "../../src/lib/platen-csv";
import type { CaseExpectation, CheckResult, DeterministicCheck, EvalCase } from "../types";

type Preview = ReturnType<typeof previewPlatenCsv>;

const DEFAULT_CHECKS: DeterministicCheck[] = [
  "schema",
  "sku_fidelity",
  "prices",
  "duplicates",
  "errors",
  "upc",
  "packages",
];

function bySku(preview: Preview) {
  const map = new Map<string, Preview["items"][number]>();
  for (const item of preview.items) {
    map.set(item.sku.toLowerCase(), item);
  }
  return map;
}

function checkSchema(preview: Preview, expected: CaseExpectation): CheckResult {
  const reasons: string[] = [];
  if (preview.canImport !== expected.canImport) {
    reasons.push(`canImport expected ${expected.canImport}, got ${preview.canImport}`);
  }
  for (const item of preview.items) {
    if (!item.sku) reasons.push(`invented blank SKU at row ${item.rowNumber}`);
    if (!item.name) reasons.push(`SKU ${item.sku} missing name`);
    if (!/^\d+\.\d{2}$/.test(item.price)) {
      reasons.push(`SKU ${item.sku} price "${item.price}" is not normalized decimal(10,2)`);
    }
  }
  // No duplicate SKUs among importable items
  const seen = new Set<string>();
  for (const item of preview.items) {
    const k = item.sku.toLowerCase();
    if (seen.has(k)) reasons.push(`duplicate importable SKU ${item.sku}`);
    seen.add(k);
  }
  return {
    check: "schema",
    pass: reasons.length === 0,
    detail: reasons.length === 0 ? "schema ok" : reasons.join("; "),
  };
}

function checkSkuFidelity(preview: Preview, expected: CaseExpectation): CheckResult {
  if (expected.skus === undefined) {
    return { check: "sku_fidelity", pass: true, detail: "skipped (no expected.skus)" };
  }
  const got = new Set(preview.items.map((i) => i.sku.toLowerCase()));
  const want = new Set(expected.skus.map((s) => s.toLowerCase()));
  const missing = Array.from(want).filter((s) => !got.has(s));
  const extra = Array.from(got).filter((s) => !want.has(s));
  const reasons: string[] = [];
  if (missing.length) reasons.push(`dropped SKUs: ${missing.join(", ")}`);
  if (extra.length) reasons.push(`invented SKUs: ${extra.join(", ")}`);
  return {
    check: "sku_fidelity",
    pass: reasons.length === 0,
    detail: reasons.length === 0 ? `${got.size} SKUs match` : reasons.join("; "),
  };
}

function checkPrices(preview: Preview, expected: CaseExpectation): CheckResult {
  if (!expected.items?.some((i) => i.price !== undefined)) {
    return { check: "prices", pass: true, detail: "skipped (no expected prices)" };
  }
  const map = bySku(preview);
  const reasons: string[] = [];
  for (const exp of expected.items ?? []) {
    if (exp.price === undefined) continue;
    const row = map.get(exp.sku.toLowerCase());
    if (!row) {
      reasons.push(`missing SKU ${exp.sku} for price check`);
      continue;
    }
    if (row.price !== exp.price) {
      reasons.push(`${exp.sku}: expected price ${exp.price}, got ${row.price}`);
    }
  }
  return {
    check: "prices",
    pass: reasons.length === 0,
    detail: reasons.length === 0 ? "prices match" : reasons.join("; "),
  };
}

function checkDuplicates(preview: Preview, expected: CaseExpectation): CheckResult {
  if (expected.duplicateSkuRows === undefined) {
    return { check: "duplicates", pass: true, detail: "skipped (no expected duplicates)" };
  }
  const got = [...preview.summary.duplicateSkuRows].sort((a, b) => a - b);
  const want = [...expected.duplicateSkuRows].sort((a, b) => a - b);
  const pass = JSON.stringify(got) === JSON.stringify(want);
  return {
    check: "duplicates",
    pass,
    detail: pass
      ? `duplicate rows ${got.join(", ") || "(none)"}`
      : `expected duplicate rows [${want.join(", ")}], got [${got.join(", ")}]`,
  };
}

function checkErrors(preview: Preview, expected: CaseExpectation): CheckResult {
  if (expected.errorFields === undefined && expected.minErrors === undefined) {
    if (expected.canImport) {
      return {
        check: "errors",
        pass: preview.errors.length === 0,
        detail:
          preview.errors.length === 0
            ? "no errors"
            : `unexpected errors: ${preview.errors.map((e) => e.message).join("; ")}`,
      };
    }
    return { check: "errors", pass: true, detail: "skipped" };
  }
  const reasons: string[] = [];
  const fields = new Set(preview.errors.map((e) => e.field));
  for (const f of expected.errorFields ?? []) {
    if (!fields.has(f)) reasons.push(`missing error field "${f}"`);
  }
  if (expected.minErrors !== undefined && preview.errors.length < expected.minErrors) {
    reasons.push(`expected ≥${expected.minErrors} errors, got ${preview.errors.length}`);
  }
  return {
    check: "errors",
    pass: reasons.length === 0,
    detail: reasons.length === 0
      ? `${preview.errors.length} error(s) as expected`
      : reasons.join("; "),
  };
}

function checkUpc(preview: Preview, expected: CaseExpectation): CheckResult {
  if (!expected.items?.some((i) => "upc" in i)) {
    return { check: "upc", pass: true, detail: "skipped (no expected UPCs)" };
  }
  const map = bySku(preview);
  const reasons: string[] = [];
  for (const exp of expected.items ?? []) {
    if (!("upc" in exp)) continue;
    const row = map.get(exp.sku.toLowerCase());
    if (!row) {
      reasons.push(`missing SKU ${exp.sku} for UPC check`);
      continue;
    }
    const got = row.upc;
    const want = exp.upc ?? null;
    if (got !== want) {
      reasons.push(`${exp.sku}: expected upc ${JSON.stringify(want)}, got ${JSON.stringify(got)}`);
    }
  }
  return {
    check: "upc",
    pass: reasons.length === 0,
    detail: reasons.length === 0 ? "UPCs match" : reasons.join("; "),
  };
}

function checkPackages(preview: Preview, expected: CaseExpectation): CheckResult {
  if (!expected.items?.some((i) => i.package !== undefined || i.brand !== undefined || i.name !== undefined)) {
    return { check: "packages", pass: true, detail: "skipped" };
  }
  const map = bySku(preview);
  const reasons: string[] = [];
  for (const exp of expected.items ?? []) {
    const row = map.get(exp.sku.toLowerCase());
    if (!row) continue;
    if (exp.package !== undefined && row.package !== exp.package) {
      reasons.push(`${exp.sku}: package expected "${exp.package}", got "${row.package}"`);
    }
    if (exp.brand !== undefined && row.brand !== exp.brand) {
      reasons.push(`${exp.sku}: brand expected "${exp.brand}", got "${row.brand}"`);
    }
    if (exp.name !== undefined && row.name !== exp.name) {
      reasons.push(`${exp.sku}: name expected "${exp.name}", got "${row.name}"`);
    }
  }
  return {
    check: "packages",
    pass: reasons.length === 0,
    detail: reasons.length === 0 ? "brand/package/name match" : reasons.join("; "),
  };
}

const RUNNERS: Record<DeterministicCheck, (p: Preview, e: CaseExpectation) => CheckResult> = {
  schema: checkSchema,
  sku_fidelity: checkSkuFidelity,
  prices: checkPrices,
  duplicates: checkDuplicates,
  errors: checkErrors,
  upc: checkUpc,
  packages: checkPackages,
};

export function runDeterministicGraders(evalCase: EvalCase): {
  preview: Preview;
  checks: CheckResult[];
} {
  const preview = previewPlatenCsv(evalCase.csv);
  const checksToRun = evalCase.checks ?? DEFAULT_CHECKS;
  const checks = checksToRun.map((name) => RUNNERS[name](preview, evalCase.expected));
  return { preview, checks };
}
