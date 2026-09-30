import { db } from "@/db";
import { projects, retails } from "@/db/schema";
import { eq, and, inArray } from "drizzle-orm";
import {
  generatePDF,
  getTemplate,
  getTheme,
  DEFAULT_TEMPLATE_ID,
  DEFAULT_THEME_ID,
  type ThemeId,
  type ColorPresetId,
  getColorPreset,
} from "@/lib/pdf";
import { getStorage, tenantStorageKey } from "@/lib/storage";
import { registerHandler } from "../worker";
import {
  JOB_TYPES,
  type PdfRenderPayload,
  type Job,
  type JobResult,
} from "../types";

export interface PdfRenderResult {
  storageKey: string;
  filename: string;
  size: number;
}

async function handlePdfRender(
  job: Job<PdfRenderPayload>
): Promise<JobResult<PdfRenderResult>> {
  const { projectId, accountId, templateId, themeId, colorPresetId } =
    job.payload;

  const template = getTemplate(templateId);
  if (!template) {
    return {
      success: false,
      error: `Invalid template: ${templateId}`,
    };
  }

  const theme = getTheme(themeId as ThemeId);
  if (!theme) {
    return {
      success: false,
      error: `Invalid theme: ${themeId}`,
    };
  }

  const colorPreset = getColorPreset(colorPresetId as ColorPresetId);

  const project = await db.query.projects.findFirst({
    where: and(eq(projects.id, projectId), eq(projects.accountId, accountId)),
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
    return {
      success: false,
      error: "Project not found",
    };
  }

  if (project.projectItems.length === 0) {
    return {
      success: false,
      error: "Project has no items",
    };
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
    const packageName = pi.item.package?.isDefault ? undefined : pi.item.package?.name;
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

  const pdfBuffer = await generatePDF(items, project.name, {
    templateId,
    themeId: themeId as ThemeId,
  });

  const storage = getStorage();
  const colorSuffix = colorPresetId !== "default" ? `_${colorPresetId}` : "";
  const filename = `${project.name.replace(/[^a-z0-9]/gi, "_")}_${templateId}_${themeId}${colorSuffix}_tags.pdf`;
  const storageKey = tenantStorageKey(accountId, "pdfs", projectId, job.id, filename);

  await storage.put(storageKey, pdfBuffer, {
    contentType: "application/pdf",
    metadata: {
      projectId,
      accountId,
      templateId,
      themeId,
      colorPresetId,
      jobId: job.id,
    },
  });

  return {
    success: true,
    data: {
      storageKey,
      filename,
      size: pdfBuffer.length,
    },
  };
}

export function registerPdfRenderHandler(): void {
  registerHandler<PdfRenderPayload, PdfRenderResult>(
    JOB_TYPES.PDF_RENDER,
    handlePdfRender
  );
}

export { handlePdfRender };
