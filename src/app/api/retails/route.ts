import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { retails, customers, items } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { getSkin } from "@/lib/skin";

const createRetailSchema = z.object({
  customerId: z.string().uuid(),
  itemId: z.string().uuid(),
  price: z.string().or(z.number()).transform((val) => String(val)),
});

const bulkUpsertRetailsSchema = z.object({
  customerId: z.string().uuid(),
  prices: z.array(
    z.object({
      itemId: z.string().uuid(),
      price: z.string().or(z.number()).transform((val) => String(val)),
    })
  ),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;
    if ((await getSkin(accountId)) === "retailer") {
      return NextResponse.json({ error: "Per-store prices are not available for retailer tenants" }, { status: 403 });
    }
    const body = await request.json();

    // Check if this is a bulk upsert request
    if (body.prices && Array.isArray(body.prices)) {
      const parsed = bulkUpsertRetailsSchema.safeParse(body);
      if (!parsed.success) {
        return NextResponse.json(
          { error: "Invalid input", details: parsed.error.flatten() },
          { status: 400 }
        );
      }

      const { customerId, prices } = parsed.data;

      // Verify customer belongs to account
      const customer = await db.query.customers.findFirst({
        where: and(
          eq(customers.id, customerId),
          eq(customers.accountId, accountId)
        ),
      });

      if (!customer) {
        return NextResponse.json(
          { error: "Customer not found" },
          { status: 404 }
        );
      }

      // Verify all items belong to account
      const itemIds = prices.map((p) => p.itemId);
      const existingItems = await db.query.items.findMany({
        where: eq(items.accountId, accountId),
      });
      const validItemIds = new Set(existingItems.map((i) => i.id));

      for (const itemId of itemIds) {
        if (!validItemIds.has(itemId)) {
          return NextResponse.json(
            { error: `Item ${itemId} not found` },
            { status: 404 }
          );
        }
      }

      // Delete existing retails for this customer
      await db
        .delete(retails)
        .where(
          and(
            eq(retails.customerId, customerId),
            eq(retails.accountId, accountId)
          )
        );

      // Insert new retails (only for prices > 0)
      const validPrices = prices.filter((p) => parseFloat(p.price) > 0);
      
      if (validPrices.length > 0) {
        await db.insert(retails).values(
          validPrices.map((p) => ({
            accountId,
            customerId,
            itemId: p.itemId,
            price: p.price,
          }))
        );
      }

      return NextResponse.json({
        success: true,
        created: validPrices.length,
      });
    }

    // Single retail upsert
    const parsed = createRetailSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { customerId, itemId, price } = parsed.data;

    // Verify customer belongs to account
    const customer = await db.query.customers.findFirst({
      where: and(
        eq(customers.id, customerId),
        eq(customers.accountId, accountId)
      ),
    });

    if (!customer) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    // Verify item belongs to account
    const item = await db.query.items.findFirst({
      where: and(eq(items.id, itemId), eq(items.accountId, accountId)),
    });

    if (!item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    // Check for existing retail
    const existingRetail = await db.query.retails.findFirst({
      where: and(
        eq(retails.customerId, customerId),
        eq(retails.itemId, itemId),
        eq(retails.accountId, accountId)
      ),
    });

    let retail;
    if (existingRetail) {
      [retail] = await db
        .update(retails)
        .set({ price, updatedAt: new Date() })
        .where(eq(retails.id, existingRetail.id))
        .returning();
    } else {
      [retail] = await db
        .insert(retails)
        .values({
          accountId,
          customerId,
          itemId,
          price,
        })
        .returning();
    }

    return NextResponse.json({ success: true, retail });
  } catch (error) {
    console.error("Create/update retail error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;
    const { searchParams } = new URL(request.url);
    const customerId = searchParams.get("customerId");

    if (!customerId) {
      return NextResponse.json(
        { error: "customerId is required" },
        { status: 400 }
      );
    }

    // Retailers have no per-store prices (Fletch, Q3); old rows are kept but never surfaced.
    if ((await getSkin(accountId)) === "retailer") {
      return NextResponse.json({ retails: [] });
    }

    const customerRetails = await db.query.retails.findMany({
      where: and(
        eq(retails.customerId, customerId),
        eq(retails.accountId, accountId)
      ),
      with: {
        item: true,
      },
    });

    return NextResponse.json({ retails: customerRetails });
  } catch (error) {
    console.error("Get retails error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
