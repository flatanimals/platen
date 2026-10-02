import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { parsePrice } from "@/lib/price";
import { db } from "@/db";
import { items, packages } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";

const createItemSchema = z.object({
  name: z.string().min(1),
  sku: z.string().min(1),
  price: z.string().or(z.number()).transform((val) => String(val)),
  description: z.string().optional(),
  packageId: z.string().uuid().optional().nullable(),
  externalId: z.string().optional().nullable(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;
    const body = await request.json();
    const parsed = createItemSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { name, sku, description, packageId, externalId } = parsed.data;
    // Same parser as the CSV importer: "$8.00" and "1,234.50" are fine,
    // negative or non-numeric prices are a 400 (never a DB error).
    const priceResult = parsePrice(parsed.data.price);
    if (!priceResult.ok) {
      return NextResponse.json(
        { error: priceResult.message, details: { formErrors: [], fieldErrors: { price: [priceResult.message] } } },
        { status: 400 }
      );
    }
    const price = priceResult.value;

    if (packageId) {
      const pkg = await db.query.packages.findFirst({
        where: and(eq(packages.id, packageId), eq(packages.accountId, accountId)),
      });

      if (!pkg) {
        return NextResponse.json(
          { error: "Package not found or unauthorized" },
          { status: 404 }
        );
      }
    }

    const existingItem = await db.query.items.findFirst({
      where: and(eq(items.accountId, accountId), eq(items.sku, sku)),
    });

    if (existingItem) {
      return NextResponse.json(
        { error: "An item with this SKU already exists" },
        { status: 409 }
      );
    }

    const [item] = await db
      .insert(items)
      .values({
        accountId,
        name,
        sku,
        price,
        description: description || null,
        packageId: packageId || null,
        externalId: externalId || null,
      })
      .returning();

    return NextResponse.json({ success: true, item });
  } catch (error) {
    console.error("Create item error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function GET() {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;

    const allItems = await db.query.items.findMany({
      where: (items, { eq }) => eq(items.accountId, accountId),
      with: {
        package: {
          with: {
            brand: true,
          },
        },
      },
    });

    return NextResponse.json({ items: allItems });
  } catch (error) {
    console.error("Get items error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
