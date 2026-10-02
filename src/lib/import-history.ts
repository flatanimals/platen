/**
 * Print changed: import history + retention (#55, docs/brand/14-print-changed-history.md).
 *
 * Every import run is recorded in `imports` (even one with nothing to review,
 * so the owner can see it happened). Each tenant keeps its newest
 * IMPORT_RETENTION runs; older ones are deleted in the same transaction as
 * the new run, and their `import_price_changes` rows go with them (ON DELETE
 * CASCADE). Projects never reference runs, so printed work is untouched.
 *
 * Retention defaults (Kern's open questions in spec §5, decided for v1.1b):
 *   1. Count, not age: last 10 runs, no day limit.
 *   2. Runs that were already printed are pruned like any other.
 *   3. Runs with nothing to review count toward the 10 (the list shows them).
 */
import { changedLine } from "@/lib/import-result";

export const IMPORT_RETENTION = 10;

export interface ImportRunCounts {
  itemsCreated: number;
  pricesChanged: number;
}

/** A run is worth a Review link when it changed a price or added an item. */
export function hasReview(run: ImportRunCounts): boolean {
  return run.pricesChanged > 0 || run.itemsCreated > 0;
}

/** Result column: the shared result-line wording, or "No price changes". */
export function historyResultText(run: ImportRunCounts): string {
  if (!hasReview(run)) return "No price changes";
  return changedLine({ created: run.itemsCreated, pricesChanged: run.pricesChanged });
}

/** Source column label from imports.format. */
export function importSourceLabel(format: string): string {
  if (format === "shopify") return "Shopify CSV";
  if (format === "platen") return "Platen CSV";
  return "CSV";
}

const WHEN = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});

/** "Sep 30 · 12:14 AM ET" (tenant time zones don't exist yet, so ET with a label). */
export function formatImportWhen(d: Date): string {
  const parts = Object.fromEntries(WHEN.formatToParts(d).map((p) => [p.type, p.value]));
  return `${parts.month} ${parts.day} · ${parts.hour}:${parts.minute} ${parts.dayPeriod} ET`;
}

export interface ImportHistoryRow {
  id: string;
  when: string;
  createdAt: string;
  source: string;
  fileName: string | null;
  result: string;
  reviewHref: string | null;
  latest: boolean;
}

export function toHistoryRows(
  runs: { id: string; format: string; fileName: string | null; createdAt: Date; itemsCreated: number; pricesChanged: number }[]
): ImportHistoryRow[] {
  return runs.slice(0, IMPORT_RETENTION).map((r, i) => ({
    id: r.id,
    when: formatImportWhen(r.createdAt),
    createdAt: r.createdAt.toISOString(),
    source: importSourceLabel(r.format),
    fileName: r.fileName,
    result: historyResultText(r),
    reviewHref: hasReview(r) ? `/dashboard/print/changed/${r.id}` : null,
    latest: i === 0,
  }));
}

/** UUID shape check, so a junk review URL shows the cleared state instead of a Postgres error. */
export function isUuid(s: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
}

export const PRUNED_IMPORT_MESSAGE =
  "This import is older than your last 10 and was cleared. Import again to review changes.";
