import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { brands } from "@/db/schema";
import { z } from "zod";

const createBrandSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  manufacturerName: z.string().optional(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;
    const body = await request.json();
    const parsed = createBrandSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { name, description, manufacturerName } = parsed.data;

    const [brand] = await db
      .insert(brands)
      .values({
        accountId,
        name,
        description: description || null,
        manufacturerName: manufacturerName || null,
      })
      .returning();

    return NextResponse.json({ success: true, brand });
  } catch (error) {
    console.error("Create brand error:", error);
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

    const allBrands = await db.query.brands.findMany({
      where: (brands, { eq }) => eq(brands.accountId, accountId),
      with: {
        packages: true,
      },
    });

    return NextResponse.json({ brands: allBrands });
  } catch (error) {
    console.error("Get brands error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
