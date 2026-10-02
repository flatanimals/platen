import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { parsePrice } from "@/lib/price";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { db } from "@/db";
import { items, packages } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";

const updateItemSchema = z.object({
  name: z.string().min(1).optional(),
  sku: z.string().min(1).optional(),
  price: z.string().or(z.number()).transform((val) => String(val)).optional(),
  description: z.string().optional(),
  packageId: z.string().uuid().optional().nullable(),
  externalId: z.string().optional().nullable(),
});

export async function PATCH(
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
    const body = await request.json();
    const parsed = updateItemSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Same parser as the CSV importer (see POST /api/items).
    if (parsed.data.price !== undefined) {
      const priceResult = parsePrice(parsed.data.price);
      if (!priceResult.ok) {
        return NextResponse.json(
          { error: priceResult.message, details: { formErrors: [], fieldErrors: { price: [priceResult.message] } } },
          { status: 400 }
        );
      }
      parsed.data.price = priceResult.value;
    }

    if (parsed.data.packageId) {
      const pkg = await db.query.packages.findFirst({
        where: and(
          eq(packages.id, parsed.data.packageId),
          eq(packages.accountId, accountId)
        ),
      });

      if (!pkg) {
        return NextResponse.json(
          { error: "Package not found or unauthorized" },
          { status: 404 }
        );
      }
    }

    if (parsed.data.sku) {
      const existingItem = await db.query.items.findFirst({
        where: and(
          eq(items.accountId, accountId),
          eq(items.sku, parsed.data.sku)
        ),
      });

      if (existingItem && existingItem.id !== params.id) {
        return NextResponse.json(
          { error: "An item with this SKU already exists" },
          { status: 409 }
        );
      }
    }

    const [item] = await db
      .update(items)
      .set({
        ...parsed.data,
        // A typed SKU replaces a generated fallback key (#50).
        ...(parsed.data.sku ? { skuGenerated: false } : {}),
        updatedAt: new Date(),
      })
      .where(and(eq(items.id, params.id), eq(items.accountId, accountId)))
      .returning();

    if (!item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, item });
  } catch (error) {
    console.error("Update item error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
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

    const [deleted] = await db
      .delete(items)
      .where(and(eq(items.id, params.id), eq(items.accountId, accountId)))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete item error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
