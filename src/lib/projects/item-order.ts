/**
 * Single source of truth for project line order (issues #46, tag order).
 *
 * Lines sort by `position`, a sequence assigned at insert, then id as a final
 * unique tie-break. Inserting lines in the order they should print is what
 * makes the order meaningful:
 *   - projects made from an import insert in CSV row order
 *     (import_price_changes.row_index, see orderByImportRow),
 *   - "Add items" inserts in the order the items were picked,
 *   - seeds insert in array order.
 * createdAt is NOT used: a multi-row insert gives every line the same now(),
 * which used to fall through to a random UUID order.
 * Quantity is never part of the order, so lines don't move when their
 * quantity changes (PR #18 rule).
 *
 * Preview, sync PDF route and async PDF job all load lines through
 * loadProjectTags() (./project-tags.ts); the project page uses
 * projectItemsOrderBy directly.
 */
import { asc } from "drizzle-orm";
import { projectItems } from "@/db/schema";

export const projectItemsOrderBy = [asc(projectItems.position), asc(projectItems.id)];

export interface OrderableProjectItem {
  id: string;
  position: number | string;
}

export function compareProjectItems(a: OrderableProjectItem, b: OrderableProjectItem): number {
  const pa = Number(a.position);
  const pb = Number(b.position);
  if (pa !== pb) return pa - pb;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function sortProjectItems<T extends OrderableProjectItem>(list: readonly T[]): T[] {
  return [...list].sort(compareProjectItems);
}

export interface ImportRowRef {
  itemId: string;
  rowIndex: number | null;
  createdAt: Date | string;
  id: string;
}

/**
 * Item ids from an import's price-change records in CSV row order. Records
 * from before row_index existed (null) go after, by createdAt then id.
 * An item listed twice keeps its first row.
 */
export function orderByImportRow(records: readonly ImportRowRef[]): string[] {
  const sorted = [...records].sort((a, b) => {
    if (a.rowIndex !== null && b.rowIndex !== null && a.rowIndex !== b.rowIndex) return a.rowIndex - b.rowIndex;
    if (a.rowIndex === null && b.rowIndex !== null) return 1;
    if (a.rowIndex !== null && b.rowIndex === null) return -1;
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    if (ta !== tb) return ta - tb;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of sorted) {
    if (!seen.has(r.itemId)) {
      seen.add(r.itemId);
      out.push(r.itemId);
    }
  }
  return out;
}
