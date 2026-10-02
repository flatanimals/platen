import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { db } from "@/db";
import { packages, brands } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";

const updatePackageSchema = z.object({
  brandId: z.string().uuid().optional(),
  name: z.string().min(1).optional(),
  size: z.string().optional(),
  unit: z.string().optional(),
  description: z.string().optional(),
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

    const pkg = await db.query.packages.findFirst({
      where: and(eq(packages.id, params.id), eq(packages.accountId, accountId)),
      with: {
        brand: true,
      },
    });

    if (!pkg) {
      return NextResponse.json({ error: "Package not found" }, { status: 404 });
    }

    return NextResponse.json({ package: pkg });
  } catch (error) {
    console.error("Get package error:", error);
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
    const parsed = updatePackageSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.brandId) {
      const brand = await db.query.brands.findFirst({
        where: and(
          eq(brands.id, parsed.data.brandId),
          eq(brands.accountId, accountId)
        ),
      });

      if (!brand) {
        return NextResponse.json(
          { error: "Brand not found or unauthorized" },
          { status: 404 }
        );
      }
    }

    const [pkg] = await db
      .update(packages)
      .set({
        ...parsed.data,
        updatedAt: new Date(),
      })
      .where(and(eq(packages.id, params.id), eq(packages.accountId, accountId)))
      .returning();

    if (!pkg) {
      return NextResponse.json({ error: "Package not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, package: pkg });
  } catch (error) {
    console.error("Update package error:", error);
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
      .delete(packages)
      .where(and(eq(packages.id, params.id), eq(packages.accountId, accountId)))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Package not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete package error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
