import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { db } from "@/db";
import { brands } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";

const updateBrandSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  manufacturerName: z.string().optional(),
});

export async function GET(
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

    const brand = await db.query.brands.findFirst({
      where: and(eq(brands.id, params.id), eq(brands.accountId, accountId)),
      with: {
        packages: true,
      },
    });

    if (!brand) {
      return NextResponse.json({ error: "Brand not found" }, { status: 404 });
    }

    return NextResponse.json({ brand });
  } catch (error) {
    console.error("Get brand error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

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
    const parsed = updateBrandSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [brand] = await db
      .update(brands)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(and(eq(brands.id, params.id), eq(brands.accountId, accountId)))
      .returning();

    if (!brand) {
      return NextResponse.json({ error: "Brand not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, brand });
  } catch (error) {
    console.error("Update brand error:", error);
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
      .delete(brands)
      .where(and(eq(brands.id, params.id), eq(brands.accountId, accountId)))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Brand not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete brand error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
