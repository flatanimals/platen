/**
 * Single source of truth for project line order (issue #46).
 *
 * Project items sort by createdAt, then id as a stable tie-breaker (a multi-add
 * inserts every row with the same now()). Quantity is never part of the order,
 * so lines don't move when their quantity changes (PR #18 rule).
 *
 * Use `projectItemsOrderBy` in every query that loads project items for the
 * project page, preview, and PDF (sync route and async job), and
 * `compareProjectItems` for any in-memory sort.
 */
import { asc } from "drizzle-orm";
import { projectItems } from "@/db/schema";

export const projectItemsOrderBy = [asc(projectItems.createdAt), asc(projectItems.id)];

export interface OrderableProjectItem {
  id: string;
  createdAt: Date | string;
}

export function compareProjectItems(a: OrderableProjectItem, b: OrderableProjectItem): number {
  const ta = new Date(a.createdAt).getTime();
  const tb = new Date(b.createdAt).getTime();
  if (ta !== tb) return ta - tb;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function sortProjectItems<T extends OrderableProjectItem>(list: readonly T[]): T[] {
  return [...list].sort(compareProjectItems);
}
