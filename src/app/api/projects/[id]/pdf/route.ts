import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/db";
import { projects, retails } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import { generatePDF, getTemplate, getTheme, DEFAULT_TEMPLATE_ID, DEFAULT_THEME_ID, type ThemeId, type ColorPresetId, getColorPreset } from "@/lib/pdf";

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
    const themeId = (searchParams.get("theme") ?? DEFAULT_THEME_ID) as ThemeId;
    const colorPresetId = (searchParams.get("colorPreset") ?? "default") as ColorPresetId;

    const template = getTemplate(templateId);
    if (!template) {
      return NextResponse.json(
        { error: `Invalid template: ${templateId}` },
        { status: 400 }
      );
    }

    const theme = getTheme(themeId);
    if (!theme) {
      return NextResponse.json(
        { error: `Invalid theme: ${themeId}` },
        { status: 400 }
      );
    }

    const colorPreset = getColorPreset(colorPresetId);

    const project = await db.query.projects.findFirst({
      where: and(eq(projects.id, params.id), eq(projects.accountId, accountId)),
      with: {
        projectItems: {
          with: {
            item: {
              with: {
                package: {
                  with: {
                    brand: true,
                  },
                },
              },
            },
          },
        },
        customer: true,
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

    let retailPriceMap: Record<string, string> = {};
    if (project.customerId && project.projectItems.length > 0) {
      const itemIds = project.projectItems.map((pi) => pi.itemId);
      const customerRetails = await db.query.retails.findMany({
        where: and(
          eq(retails.customerId, project.customerId),
          inArray(retails.itemId, itemIds)
        ),
      });
      customerRetails.forEach((r) => {
        retailPriceMap[r.itemId] = r.price;
      });
    }

    const items = project.projectItems.map((pi) => {
      const effectivePrice = retailPriceMap[pi.itemId] || pi.item.price;
      const brandName = pi.item.package?.brand?.name;
      const packageName = pi.item.package?.name;
      const displayName = brandName
        ? `${brandName} ${pi.item.name}`
        : pi.item.name;

      return {
        name: displayName,
        sku: pi.item.sku,
        price: effectivePrice,
        brand: brandName || undefined,
        package: packageName || undefined,
        description: packageName || pi.item.description,
        quantity: parseInt(pi.quantity, 10),
        ...(colorPresetId !== "default" && { colors: colorPreset.colors }),
      };
    });

    const pdfBuffer = await generatePDF(items, project.name, { templateId, themeId });

    const colorSuffix = colorPresetId !== "default" ? `_${colorPresetId}` : "";
    const filename = `${project.name.replace(/[^a-z0-9]/gi, "_")}_${templateId}_${themeId}${colorSuffix}_tags.pdf`;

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
