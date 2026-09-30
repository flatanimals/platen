/**
 * Skipped-rows breakdown for import preview and result (#53).
 *
 * One list of { rowNumber, reason } entries per file, grouped into buckets
 * with counts and row numbers. `total` is always the sum of the bucket
 * counts, so what the UI shows adds up to the total skipped.
 */

export type SkipReason =
  | "no_price"
  | "duplicate_sku"
  | "error"
  | "draft"
  | "archived"
  | "gift_card"
  | "image_only"
  | "no_handle"
  | "no_parent"
  | "empty_row";

export const SKIP_REASON_ORDER: SkipReason[] = [
  "no_price",
  "duplicate_sku",
  "error",
  "draft",
  "archived",
  "gift_card",
  "image_only",
  "no_handle",
  "no_parent",
  "empty_row",
];

export const SKIP_REASON_LABELS: Record<SkipReason, string> = {
  no_price: "no price",
  duplicate_sku: "duplicate SKU",
  error: "error",
  draft: "draft",
  archived: "archived",
  gift_card: "gift card",
  image_only: "image only",
  no_handle: "no handle",
  no_parent: "no parent product",
  empty_row: "empty row",
};

export interface SkipBucket {
  reason: SkipReason;
  label: string;
  count: number;
  rows: number[];
}

export interface SkipBreakdown {
  total: number;
  /** Non-empty buckets only, in SKIP_REASON_ORDER. */
  buckets: SkipBucket[];
}

export interface SkipEntry {
  rowNumber: number;
  reason: SkipReason;
}

/** A row is counted once: the first reason given for it wins. */
export function buildSkipBreakdown(entries: SkipEntry[]): SkipBreakdown {
  const seen = new Set<number>();
  const byReason = new Map<SkipReason, number[]>();
  for (const { rowNumber, reason } of entries) {
    if (seen.has(rowNumber)) continue;
    seen.add(rowNumber);
    const rows = byReason.get(reason) ?? [];
    rows.push(rowNumber);
    byReason.set(reason, rows);
  }
  const buckets = SKIP_REASON_ORDER.filter((r) => byReason.has(r)).map((reason) => {
    const rows = byReason.get(reason)!.sort((a, b) => a - b);
    return { reason, label: SKIP_REASON_LABELS[reason], count: rows.length, rows };
  });
  return { total: buckets.reduce((sum, b) => sum + b.count, 0), buckets };
}

const MAX_ROWS_SHOWN = 10;

/** "no price 1 (row 4) · duplicate SKU 2 (rows 3, 5)"; long row lists end with "+N more". */
export function formatSkipBucket(bucket: SkipBucket): string {
  const shown = bucket.rows.slice(0, MAX_ROWS_SHOWN).join(", ");
  const more = bucket.rows.length > MAX_ROWS_SHOWN ? `, +${bucket.rows.length - MAX_ROWS_SHOWN} more` : "";
  return `${bucket.label} ${bucket.count} (row${bucket.rows.length === 1 ? "" : "s"} ${shown}${more})`;
}

export function formatSkipBreakdown(breakdown: SkipBreakdown): string {
  return breakdown.buckets.map(formatSkipBucket).join(" · ");
}
