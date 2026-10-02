import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { parsePrice } from "@/lib/price";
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

      // One price per item: a repeated item would hit the store+item unique
      // index mid-insert. Refuse it up front.
      const timesListed = new Map<string, number>();
      for (const p of prices) timesListed.set(p.itemId, (timesListed.get(p.itemId) ?? 0) + 1);
      const duplicates = Array.from(timesListed).filter(([, n]) => n > 1).map(([id]) => id);
      if (duplicates.length > 0) {
        return NextResponse.json(
          { error: "An item is listed more than once. Nothing was saved.", duplicateItemIds: duplicates },
          { status: 400 }
        );
      }

      // Validate every price before writing anything. Blank or zero means
      // "no store price" (dropped); negative or non-numeric is a 400.
      const normalized: { itemId: string; price: string }[] = [];
      const invalid: { itemId: string; message: string }[] = [];
      for (const p of prices) {
        const result = parsePrice(p.price);
        if (result.ok) {
          if (parseFloat(result.value) > 0) normalized.push({ itemId: p.itemId, price: result.value });
        } else if (result.reason !== "blank") {
          invalid.push({ itemId: p.itemId, message: result.message });
        }
      }
      if (invalid.length > 0) {
        return NextResponse.json(
          {
            error:
              invalid.length === 1
                ? `${invalid[0].message}. Nothing was saved.`
                : `${invalid.length} prices are not valid amounts (first: ${invalid[0].message}). Nothing was saved.`,
            invalidPrices: invalid,
          },
          { status: 400 }
        );
      }
      const validPrices = normalized;

      // Replace this store's price list atomically: either the whole new list
      // is saved or the old one is left as it was.
      await db.transaction(async (tx) => {
        await tx
          .delete(retails)
          .where(and(eq(retails.customerId, customerId), eq(retails.accountId, accountId)));
        if (validPrices.length > 0) {
          await tx.insert(retails).values(
            validPrices.map((p) => ({
              accountId,
              customerId,
              itemId: p.itemId,
              price: p.price,
            }))
          );
        }
      });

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

    const { customerId, itemId } = parsed.data;
    const priceResult = parsePrice(parsed.data.price);
    if (!priceResult.ok) {
      return NextResponse.json(
        { error: priceResult.message, fieldErrors: { price: [priceResult.message] } },
        { status: 400 }
      );
    }
    const price = priceResult.value;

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
    const invalidId = notFoundForInvalidIds(customerId);
    if (invalidId) return invalidId;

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
