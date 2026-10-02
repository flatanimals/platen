import { loadProjectTags } from "@/lib/projects/project-tags";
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
  const loaded = await loadProjectTags(projectId, accountId);

  if (!loaded) {
    return {
      success: false,
      error: "Project not found",
    };
  }
  const { project, tags: baseTags } = loaded;

  if (project.projectItems.length === 0) {
    return {
      success: false,
      error: "Project has no items",
    };
  }

  // Same loader as the sync PDF route and the preview (order, store prices,
  // tag mapping), so the worker prints exactly what the preview shows.
  const items =
    colorPresetId !== "default"
      ? baseTags.map((tag) => ({ ...tag, colors: colorPreset.colors }))
      : baseTags;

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
