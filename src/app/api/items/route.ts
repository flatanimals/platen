import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { items } from "@/db/schema";
import { z } from "zod";

const createItemSchema = z.object({
  name: z.string().min(1),
  sku: z.string().min(1),
  price: z.string().or(z.number()).transform((val) => String(val)),
  description: z.string().optional(),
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

    const { name, sku, price, description } = parsed.data;

    const [item] = await db
      .insert(items)
      .values({
        accountId,
        name,
        sku,
        price,
        description: description || null,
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
