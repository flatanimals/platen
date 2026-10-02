import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { db } from "@/db";
import { projectItems, projects, items } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { z } from "zod";

const addItemsSchema = z.object({
  itemId: z.string().uuid().optional(),
  itemIds: z.array(z.string().uuid()).optional(),
  quantity: z.number().int().min(1).max(9999).optional().default(1),
}).refine((data) => data.itemId || (data.itemIds && data.itemIds.length > 0), {
  message: "Either itemId or itemIds must be provided",
});

export async function POST(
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

    const project = await db.query.projects.findFirst({
      where: and(eq(projects.id, params.id), eq(projects.accountId, accountId)),
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = addItemsSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const itemIdsToAdd = parsed.data.itemIds ?? [parsed.data.itemId!];
    const quantity = parsed.data.quantity;

    const validItems = await db.query.items.findMany({
      where: and(
        inArray(items.id, itemIdsToAdd),
        eq(items.accountId, accountId)
      ),
    });

    if (validItems.length === 0) {
      return NextResponse.json({ error: "No valid items found" }, { status: 404 });
    }

    // Keep the order the items were picked in (the DB returns them in any
    // order); project_items.position follows this insert order.
    const found = new Set(validItems.map((item) => item.id));
    const validItemIds = Array.from(new Set(itemIdsToAdd)).filter((id) => found.has(id));

    const insertedItems = await db
      .insert(projectItems)
      .values(
        validItemIds.map((itemId) => ({
          projectId: params.id,
          itemId,
          quantity: String(quantity),
        }))
      )
      .returning();

    return NextResponse.json({
      success: true,
      projectItems: insertedItems,
      addedCount: insertedItems.length,
    });
  } catch (error) {
    console.error("Add project item error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
