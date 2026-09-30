import { db } from "@/db";
import { retails } from "@/db/schema";
import { and, eq, inArray } from "drizzle-orm";
import { getSkin } from "./skin";

export type StorePrices = { priceMap: Record<string, string>; found: number };

/**
 * The one lookup for per-store prices on tags (preview, project page, sync and async PDF).
 * Retailer tenants never get store prices (Fletch, Q3); existing rows are kept but ignored.
 */
export async function loadStorePrices(
  accountId: string,
  customerId: string | null | undefined,
  itemIds: string[]
): Promise<StorePrices> {
  if (!customerId || itemIds.length === 0) return { priceMap: {}, found: 0 };
  if ((await getSkin(accountId)) === "retailer") return { priceMap: {}, found: 0 };
  const rows = await db.query.retails.findMany({
    where: and(
      eq(retails.accountId, accountId),
      eq(retails.customerId, customerId),
      inArray(retails.itemId, itemIds)
    ),
  });
  const priceMap: Record<string, string> = {};
  for (const r of rows) priceMap[r.itemId] = r.price;
  return { priceMap, found: rows.length };
}
