import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { imports } from "@/db/schema";
import { IMPORT_RETENTION, toHistoryRows } from "@/lib/import-history";

/**
 * GET /api/imports
 * Signed-in only. The tenant's recent import runs for the "Recent imports"
 * card on /dashboard/import (#55): newest first, at most IMPORT_RETENTION.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  const accountId = (session?.user as { accountId?: string } | undefined)?.accountId;
  if (!session?.user || !accountId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const runs = await db
    .select({
      id: imports.id,
      format: imports.format,
      fileName: imports.fileName,
      createdAt: imports.createdAt,
      itemsCreated: imports.itemsCreated,
      pricesChanged: imports.pricesChanged,
    })
    .from(imports)
    .where(eq(imports.accountId, accountId))
    .orderBy(desc(imports.createdAt), desc(imports.id))
    .limit(IMPORT_RETENTION);

  const rows = toHistoryRows(
    runs.map((r) => ({ ...r, itemsCreated: Number(r.itemsCreated), pricesChanged: Number(r.pricesChanged) }))
  );
  return NextResponse.json({ imports: rows }, { headers: { "Cache-Control": "no-store" } });
}
