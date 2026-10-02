import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { db } from "@/db";
import { retails } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { getSkin } from "@/lib/skin";

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const invalidId = notFoundForInvalidIds(params.id);
    if (invalidId) return invalidId;

    const accountId = (session.user as any).accountId;
    if ((await getSkin(accountId)) === "retailer") {
      return NextResponse.json({ error: "Per-store prices are not available for retailer tenants" }, { status: 403 });
    }

    const existingRetail = await db.query.retails.findFirst({
      where: and(
        eq(retails.id, params.id),
        eq(retails.accountId, accountId)
      ),
    });

    if (!existingRetail) {
      return NextResponse.json({ error: "Retail price not found" }, { status: 404 });
    }

    await db
      .delete(retails)
      .where(
        and(eq(retails.id, params.id), eq(retails.accountId, accountId))
      );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete retail error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
