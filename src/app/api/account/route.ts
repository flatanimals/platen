import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { accounts } from "@/db/schema";

/**
 * GET /api/account
 * Signed-in only. Returns the caller's own tenant: { account: { id, name } }.
 * Read-only and scoped to the session's accountId, so it exposes nothing the
 * dashboard doesn't already show the user. scripts/smoke-prod.ts uses it to
 * confirm it signed in to the smoke tenant before writing anything.
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const session = await auth();
  const accountId = (session?.user as { accountId?: string } | undefined)?.accountId;
  if (!session?.user || !accountId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const account = await db.query.accounts.findFirst({
    where: eq(accounts.id, accountId),
    columns: { id: true, name: true },
  });
  if (!account) {
    return NextResponse.json({ error: "Account not found" }, { status: 404 });
  }

  return NextResponse.json({ account }, { headers: { "Cache-Control": "no-store" } });
}
