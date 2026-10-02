import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { db } from "@/db";
import { projectItems, projects } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";

const updateQuantitySchema = z.object({
  quantity: z.number().int().min(1).max(9999),
});

export async function PATCH(
  request: NextRequest,
  { params }: { params: { id: string; itemId: string } }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const invalidId = notFoundForInvalidIds(params.id, params.itemId);
    if (invalidId) return invalidId;

    const accountId = (session.user as any).accountId;

    const project = await db.query.projects.findFirst({
      where: and(eq(projects.id, params.id), eq(projects.accountId, accountId)),
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const body = await request.json();
    const parsed = updateQuantitySchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [updated] = await db
      .update(projectItems)
      .set({ quantity: String(parsed.data.quantity) })
      .where(
        and(
          eq(projectItems.id, params.itemId),
          eq(projectItems.projectId, params.id)
        )
      )
      .returning();

    if (!updated) {
      return NextResponse.json({ error: "Item not in project" }, { status: 404 });
    }

    return NextResponse.json({ success: true, projectItem: updated });
  } catch (error) {
    console.error("Update project item error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string; itemId: string } }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const invalidId = notFoundForInvalidIds(params.id, params.itemId);
    if (invalidId) return invalidId;

    const accountId = (session.user as any).accountId;

    const project = await db.query.projects.findFirst({
      where: and(eq(projects.id, params.id), eq(projects.accountId, accountId)),
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    const [deleted] = await db
      .delete(projectItems)
      .where(
        and(
          eq(projectItems.id, params.itemId),
          eq(projectItems.projectId, params.id)
        )
      )
      .returning();

    if (!deleted) {
      return NextResponse.json({ error: "Item not in project" }, { status: 404 });
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Remove project item error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
