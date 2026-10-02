import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { notFoundForInvalidIds } from "@/lib/route-ids";
import { loadProjectTags } from "@/lib/projects/project-tags";
import { generatePDF } from "@/lib/pdf";
import { parsePdfParams } from "@/lib/templates/pdf-params";

export async function GET(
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

    const { searchParams } = new URL(request.url);
    const pdfParams = parsePdfParams(searchParams);
    if (!pdfParams.ok) {
      return NextResponse.json({ error: pdfParams.error }, { status: 400 });
    }
    const { templateId, themeId, colorPresetId, colorPreset } = pdfParams;

    const loaded = await loadProjectTags(params.id, accountId);

    if (!loaded) {
      return NextResponse.json({ error: "Project not found" }, { status: 404 });
    }
    const { project, tags: baseTags } = loaded;

    if (project.projectItems.length === 0) {
      return NextResponse.json(
        { error: "Project has no items" },
        { status: 400 }
      );
    }

    const items = colorPresetId !== "default"
      ? baseTags.map((tag) => ({ ...tag, colors: colorPreset.colors }))
      : baseTags;

    const pdfBuffer = await generatePDF(items, project.name, { templateId, themeId });

    const colorSuffix = colorPresetId !== "default" ? `_${colorPresetId}` : "";
    // Every part is reduced to [A-Za-z0-9_-] so nothing can break out of the
    // quoted header value (the ids are already registry keys; belt and braces).
    const safe = (s: string) => s.replace(/[^a-z0-9-]/gi, "_");
    const filename = `${project.name.replace(/[^a-z0-9]/gi, "_")}_${safe(templateId)}_${safe(themeId)}${safe(colorSuffix)}_tags.pdf`;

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
