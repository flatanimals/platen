import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { projectItems, projects } from "@/db/schema";
import { eq, and } from "drizzle-orm";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string; itemId: string } }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;

    // Verify project belongs to account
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
