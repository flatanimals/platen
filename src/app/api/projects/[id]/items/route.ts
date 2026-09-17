import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { projectItems, projects, items } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";

const addItemSchema = z.object({
  itemId: z.string().uuid(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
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

    const body = await request.json();
    const parsed = addItemSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid input", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    // Verify item belongs to account
    const item = await db.query.items.findFirst({
      where: and(eq(items.id, parsed.data.itemId), eq(items.accountId, accountId)),
    });

    if (!item) {
      return NextResponse.json({ error: "Item not found" }, { status: 404 });
    }

    const [projectItem] = await db
      .insert(projectItems)
      .values({
        projectId: params.id,
        itemId: parsed.data.itemId,
      })
      .returning();

    return NextResponse.json({ success: true, projectItem });
  } catch (error) {
    console.error("Add project item error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
