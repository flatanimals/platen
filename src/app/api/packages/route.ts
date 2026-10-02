import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { db } from "@/db";
import { packages, brands } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";

const createPackageSchema = z.object({
  brandId: z.string().uuid(),
  name: z.string().min(1),
  size: z.string().optional(),
  unit: z.string().optional(),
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
    const parsed = createPackageSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { brandId, name, size, unit, description } = parsed.data;

    const brand = await db.query.brands.findFirst({
      where: and(eq(brands.id, brandId), eq(brands.accountId, accountId)),
    });

    if (!brand) {
      return NextResponse.json(
        { error: "Brand not found or unauthorized" },
        { status: 404 }
      );
    }

    const [pkg] = await db
      .insert(packages)
      .values({
        accountId,
        brandId,
        name,
        size: size || null,
        unit: unit || null,
        description: description || null,
      })
      .returning();

    return NextResponse.json({ success: true, package: pkg });
  } catch (error) {
    console.error("Create package error:", error);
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
    const brandId = searchParams.get("brandId");
    if (brandId) {
      const invalidId = notFoundForInvalidIds(brandId);
      if (invalidId) return invalidId;
    }

    let allPackages;
    if (brandId) {
      allPackages = await db.query.packages.findMany({
        where: and(
          eq(packages.accountId, accountId),
          eq(packages.brandId, brandId)
        ),
        with: {
          brand: true,
        },
      });
    } else {
      allPackages = await db.query.packages.findMany({
        where: eq(packages.accountId, accountId),
        with: {
          brand: true,
        },
      });
    }

    return NextResponse.json({ packages: allPackages });
  } catch (error) {
    console.error("Get packages error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
