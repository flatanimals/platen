import { db } from "@/db";
import { accounts } from "@/db/schema";
import { eq } from "drizzle-orm";
import { terms, type Skin, type Terms } from "./terms";

/** Server-only: the signed-in tenant's skin (#49). */
export async function getSkin(accountId: string | undefined | null): Promise<Skin> {
  if (!accountId) return "distributor";
  const row = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId), columns: { skin: true } });
  return row?.skin === "retailer" ? "retailer" : "distributor";
}

export async function getTerms(accountId: string | undefined | null): Promise<Terms> {
  return terms(await getSkin(accountId));
}
