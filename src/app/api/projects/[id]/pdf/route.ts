import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { projects } from "@/db/schema";
import { eq, and } from "drizzle-orm";
import { generatePDF, getTemplate, DEFAULT_TEMPLATE_ID } from "@/lib/pdf";

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const accountId = (session.user as any).accountId;

    const { searchParams } = new URL(request.url);
    const templateId = searchParams.get("template") ?? DEFAULT_TEMPLATE_ID;

    const template = getTemplate(templateId);
    if (!template) {
      return NextResponse.json(
        { error: `Invalid template: ${templateId}` },
        { status: 400 }
      );
    }

    const project = await db.query.projects.findFirst({
      where: and(eq(projects.id, params.id), eq(projects.accountId, accountId)),
      with: {
        projectItems: {
          with: {
            item: true,
          },
        },
      },
    });

    if (!project) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }

    if (project.projectItems.length === 0) {
      return NextResponse.json(
        { error: "Project has no items" },
        { status: 400 }
      );
    }

    const items = project.projectItems.map((pi) => ({
      name: pi.item.name,
      sku: pi.item.sku,
      price: pi.item.price,
      description: pi.item.description,
      quantity: parseInt(pi.quantity, 10),
    }));

    const pdfBuffer = await generatePDF(items, project.name, { templateId });

    const filename = `${project.name.replace(/[^a-z0-9]/gi, "_")}_${templateId}_tags.pdf`;

    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    console.error("Generate PDF error:", error);
    return NextResponse.json(
      { error: "Failed to generate PDF" },
      { status: 500 }
    );
  }
}
