import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { imports, importPriceChanges, projects, projectItems, items } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { z } from "zod";

const createProjectSchema = z.object({
  itemIds: z.array(z.string().uuid()).min(1, "At least one item is required"),
  name: z.string().optional(),
  quantity: z.number().int().min(1).max(9999).optional().default(1),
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

    const accountId = (session.user as any).accountId;
    const importId = params.id;

    const importRecord = await db.query.imports.findFirst({
      where: and(eq(imports.id, importId), eq(imports.accountId, accountId)),
    });

    if (!importRecord) {
      return NextResponse.json({ error: "Import not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = createProjectSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { itemIds, name, quantity } = parsed.data;

    const priceChangeRecords = await db.query.importPriceChanges.findMany({
      where: and(
        eq(importPriceChanges.importId, importId),
        inArray(importPriceChanges.itemId, itemIds)
      ),
    });

    const validItemIds = priceChangeRecords.map((pc) => pc.itemId);

    if (validItemIds.length === 0) {
      return NextResponse.json(
        { error: "No valid items found from this import's price changes" },
        { status: 400 }
      );
    }

    const validItems = await db.query.items.findMany({
      where: and(
        inArray(items.id, validItemIds),
        eq(items.accountId, accountId)
      ),
    });

    if (validItems.length === 0) {
      return NextResponse.json(
        { error: "No valid items found" },
        { status: 404 }
      );
    }

    const today = new Date();
    const dateStr = today.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    const projectName = name || `Changed prices · ${dateStr}`;

    const [project] = await db
      .insert(projects)
      .values({
        accountId,
        name: projectName,
        description: `Created from import on ${today.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}`,
        customerId: null,
      })
      .returning();

    await db.insert(projectItems).values(
      validItems.map((item) => ({
        projectId: project.id,
        itemId: item.id,
        quantity: String(quantity),
      }))
    );

    return NextResponse.json({
      success: true,
      project: {
        id: project.id,
        name: project.name,
        itemCount: validItems.length,
      },
    });
  } catch (error) {
    console.error("Create print project error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
