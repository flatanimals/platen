import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { isUuid } from "@/lib/import-history";
import { db } from "@/db";
import { imports, importPriceChanges, projects, projectItems, items, customers } from "@/db/schema";
import { eq, and, inArray, like } from "drizzle-orm";
import { uniqueProjectName } from "@/lib/import-result";
import { orderByImportRow } from "@/lib/projects/item-order";
import { z } from "zod";
import { getTerms } from "@/lib/skin";

const createProjectSchema = z.object({
  itemIds: z.array(z.string().uuid()).min(1, "At least one item is required"),
  name: z.string().optional(),
  quantity: z.number().int().min(1).max(9999).optional().default(1),
  customerId: z.string().uuid().nullable().optional(),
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
    // A pruned or junk id is a plain 404, never a Postgres uuid error (#55 history).
    if (!isUuid(importId)) {
      return NextResponse.json({ error: "Import not found" }, { status: 404 });
    }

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

    const { itemIds, name, quantity, customerId } = parsed.data;

    // Store picker (#55): the store must belong to this tenant. It only links the project;
    // prices stay shop-wide (retailers) or follow the shared store-price loader (distributors).
    if (customerId) {
      const store = await db.query.customers.findFirst({
        where: and(eq(customers.id, customerId), eq(customers.accountId, accountId)),
        columns: { id: true },
      });
      if (!store) {
        // "Account not found" for distributors, "Store not found" for retailers.
        const t = await getTerms(accountId).catch(() => null);
        return NextResponse.json({ error: `${t?.account ?? "Store"} not found` }, { status: 400 });
      }
    }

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
    // Tenant timezone is a later setting; ET for now so a 9 PM run keeps today's date.
    const dateStr = today.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      timeZone: "America/New_York",
    });
    let projectName = name;
    if (!projectName) {
      const base = `Changed prices · ${dateStr}`;
      const sameDay = await db
        .select({ name: projects.name })
        .from(projects)
        .where(and(eq(projects.accountId, accountId), like(projects.name, `${base}%`)));
      projectName = uniqueProjectName(base, sameDay.map((p) => p.name));
    }

    const [project] = await db
      .insert(projects)
      .values({
        accountId,
        name: projectName,
        description: `Created from import on ${today.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
          timeZone: "America/New_York",
        })}`,
        customerId: customerId ?? null,
      })
      .returning();

    // Insert lines in CSV row order: project_items.position is a sequence, so
    // this insert order is the print order (preview, sync PDF, worker PDF).
    const validIds = new Set(validItems.map((item) => item.id));
    const orderedItemIds = orderByImportRow(priceChangeRecords).filter((id) => validIds.has(id));
    await db.insert(projectItems).values(
      orderedItemIds.map((itemId) => ({
        projectId: project.id,
        itemId,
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
