import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { db } from "@/db";
import { projects, customers } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";

const updateProjectSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional().nullable(),
  customerId: z.string().uuid().optional().nullable(),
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
    const parsed = updateProjectSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { customerId, ...rest } = parsed.data;

    if (customerId !== undefined && customerId !== null) {
      const customer = await db.query.customers.findFirst({
        where: and(
          eq(customers.id, customerId),
          eq(customers.accountId, accountId)
        ),
      });
      if (!customer) {
        return NextResponse.json({ error: "Customer not found" }, { status: 404 });
      }
    }

    const [project] = await db
      .update(projects)
      .set({
        ...rest,
        ...(customerId !== undefined && { customerId: customerId || null }),
        updatedAt: new Date(),
      })
      .where(and(eq(projects.id, params.id), eq(projects.accountId, accountId)))
      .returning();

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true, project });
  } catch (error) {
    console.error("Update project error:", error);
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
      .delete(projects)
      .where(and(eq(projects.id, params.id), eq(projects.accountId, accountId)))
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Delete project error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
