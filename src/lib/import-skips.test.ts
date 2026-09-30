import { describe, it, expect } from "vitest";
import { buildSkipBreakdown, formatSkipBreakdown } from "./import-skips";

describe("buildSkipBreakdown (#53)", () => {
  it("groups rows by reason in a fixed order, with sorted row numbers, and total = sum of counts", () => {
    const b = buildSkipBreakdown([
      { rowNumber: 9, reason: "image_only" },
      { rowNumber: 5, reason: "duplicate_sku" },
      { rowNumber: 4, reason: "no_price" },
      { rowNumber: 3, reason: "duplicate_sku" },
      { rowNumber: 7, reason: "error" },
    ]);
    expect(b.buckets.map((x) => [x.reason, x.count, x.rows])).toEqual([
      ["no_price", 1, [4]],
      ["duplicate_sku", 2, [3, 5]],
      ["error", 1, [7]],
      ["image_only", 1, [9]],
    ]);
    expect(b.total).toBe(5);
    expect(b.total).toBe(b.buckets.reduce((s, x) => s + x.rows.length, 0));
  });

  it("counts a row once (first reason wins) so buckets never exceed the total", () => {
    const b = buildSkipBreakdown([
      { rowNumber: 3, reason: "error" },
      { rowNumber: 3, reason: "duplicate_sku" },
    ]);
    expect(b).toEqual({ total: 1, buckets: [{ reason: "error", label: "error", count: 1, rows: [3] }] });
  });

  it("formats counts with row numbers and truncates long lists", () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ rowNumber: i + 2, reason: "no_price" as const }));
    expect(formatSkipBreakdown(buildSkipBreakdown([...rows, { rowNumber: 30, reason: "draft" }]))).toBe(
      "no price 12 (rows 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, +2 more) · draft 1 (row 30)"
    );
    expect(buildSkipBreakdown([])).toEqual({ total: 0, buckets: [] });
  });
});
