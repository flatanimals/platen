import fs from "fs/promises";
import os from "os";
import path from "path";
import { generatePDF, type TagData } from "@/lib/pdf";
import {
  getTemplate,
  getDefaultTemplate,
  DEFAULT_TEMPLATE_ID,
} from "@/lib/templates/registry";
import {
  DEFAULT_THEME_ID,
  getTheme,
  isColorPresetId,
  COLOR_PRESETS,
  type ThemeId,
} from "@/lib/templates/themes";
import { requireAccountId } from "./account";
import { PlatenServiceError } from "./errors";
import type { PlatenStore } from "./store";
import type { GenerateProjectPdfInput, GenerateProjectPdfResult } from "./types";

const SAFE_ROOTS = () => [
  path.resolve(os.tmpdir(), "platen-mcp"),
  path.resolve(process.cwd(), "tmp", "platen-pdfs"),
];

export type PdfGenerator = (
  items: TagData[],
  projectName: string,
  options: { templateId: string; themeId: ThemeId }
) => Promise<Buffer>;

export interface GeneratePdfDeps {
  generatePdf?: PdfGenerator;
  writeFile?: (filePath: string, data: Buffer) => Promise<void>;
  mkdir?: (dir: string, opts?: { recursive?: boolean }) => Promise<unknown>;
}

function show(v: string): string {
  return v.slice(0, 64).replace(/[^\x20-\x7e]/g, "?");
}

export function resolveSafeOutputPath(requested?: string, projectId?: string): string {
  const defaultRoot = SAFE_ROOTS()[0];
  const fallbackName = `project-${projectId ?? "tags"}-${Date.now()}.pdf`;

  if (!requested || requested.trim() === "") {
    return path.join(defaultRoot, fallbackName);
  }

  const trimmed = requested.trim();
  if (trimmed.includes("\0")) {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "outputPath",
      message: "outputPath contains an invalid null byte",
      hint: "Pass a normal filesystem path under the temp or ./tmp/platen-pdfs directory.",
    });
  }

  const resolved = path.isAbsolute(trimmed)
    ? path.resolve(trimmed)
    : path.resolve(SAFE_ROOTS()[1], trimmed);

  const allowed = SAFE_ROOTS();
  const ok = allowed.some(
    (root) => resolved === root || resolved.startsWith(root + path.sep)
  );
  if (!ok) {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "outputPath",
      message: "outputPath is outside the allowed output directories",
      hint: `Use a path under ${allowed[0]} or ${allowed[1]} (relative paths resolve under the latter).`,
    });
  }

  if (!resolved.toLowerCase().endsWith(".pdf")) {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "outputPath",
      message: "outputPath must end with .pdf",
      hint: "Provide a filename like my-tags.pdf.",
    });
  }

  return resolved;
}

function linesToTagData(
  lines: Array<{
    name: string;
    sku: string;
    price: string;
    quantity: number;
    brandName?: string;
    packageName?: string;
  }>,
  colors?: TagData["colors"]
): TagData[] {
  return lines.map((line) => {
    const brand = line.brandName;
    const displayName = brand ? `${brand} ${line.name}` : line.name;
    return {
      name: displayName,
      sku: line.sku,
      price: line.price,
      quantity: line.quantity,
      brand,
      package: line.packageName,
      description: line.packageName,
      colors,
    };
  });
}

export async function generateProjectPdf(
  input: GenerateProjectPdfInput,
  store: PlatenStore,
  deps: GeneratePdfDeps = {}
): Promise<GenerateProjectPdfResult> {
  const accountId = requireAccountId(input.accountId);

  if (!input.projectId || typeof input.projectId !== "string") {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "projectId",
      message: "projectId is required",
      hint: "Pass the project UUID returned by create_tag_project.",
    });
  }
  const projectIdOk =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      input.projectId
    );
  if (!projectIdOk) {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "projectId",
      message: "projectId must be a UUID",
      hint: "Use the project.id from create_tag_project.",
    });
  }

  const templateId = input.templateId ?? DEFAULT_TEMPLATE_ID;
  const themeId = (input.themeId ?? DEFAULT_THEME_ID) as ThemeId;
  const colorPresetId = input.colorPresetId ?? "default";

  const template = getTemplate(templateId);
  if (!template) {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "templateId",
      message: `Invalid template: ${show(templateId)}`,
      hint: `Use a registry template id (default: ${DEFAULT_TEMPLATE_ID}).`,
    });
  }
  if (!getTheme(themeId)) {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "themeId",
      message: `Invalid theme: ${show(String(themeId))}`,
      hint: `Use a registry theme id (default: ${DEFAULT_THEME_ID}).`,
    });
  }
  if (!isColorPresetId(colorPresetId)) {
    throw new PlatenServiceError({
      code: "INVALID_ARGUMENT",
      field: "colorPresetId",
      message: `Invalid color preset: ${show(colorPresetId)}`,
      hint: "Use a known colorPreset id or omit for default.",
    });
  }

  await store.ensureAccount(accountId);

  const loaded = await store.loadProjectTagLines(accountId, input.projectId);
  if (!loaded) {
    throw new PlatenServiceError({
      code: "NOT_FOUND",
      field: "projectId",
      message: `Project ${input.projectId} not found for account ${accountId}`,
      hint: "Confirm projectId was created under this accountId (tenant isolation).",
    });
  }

  if (loaded.lines.length === 0) {
    throw new PlatenServiceError({
      code: "EMPTY_PROJECT",
      field: "projectId",
      message: "Project has no items",
      hint: "Add catalog items via create_tag_project before generating a PDF.",
    });
  }

  const colorPreset = COLOR_PRESETS[colorPresetId];
  const colors = colorPresetId !== "default" ? colorPreset.colors : undefined;
  const tags = linesToTagData(loaded.lines, colors);
  const tagCount = tags.reduce((sum, t) => sum + (t.quantity ?? 1), 0);
  const pageCount = Math.max(1, Math.ceil(tagCount / (template.tagsPerSheet || getDefaultTemplate().tagsPerSheet)));

  const outputPath = resolveSafeOutputPath(input.outputPath, input.projectId);
  const generatePdf = deps.generatePdf ?? generatePDF;
  const writeFile = deps.writeFile ?? fs.writeFile;
  const mkdir = deps.mkdir ?? ((dir: string, opts?: { recursive?: boolean }) => fs.mkdir(dir, opts));

  let pdfBuffer: Buffer;
  try {
    pdfBuffer = await generatePdf(tags, loaded.project.name, { templateId, themeId });
  } catch (err) {
    throw new PlatenServiceError({
      code: "INTERNAL",
      message: "PDF generation failed",
      hint: "Ensure Playwright Chromium is installed (`npx playwright install chromium`).",
      details: err instanceof Error ? { message: err.message } : undefined,
    });
  }

  try {
    await mkdir(path.dirname(outputPath), { recursive: true });
    await writeFile(outputPath, pdfBuffer);
  } catch (err) {
    throw new PlatenServiceError({
      code: "IO_ERROR",
      field: "outputPath",
      message: `Failed to write PDF to ${outputPath}`,
      hint: "Check directory permissions or choose another safe outputPath.",
      details: err instanceof Error ? { message: err.message } : undefined,
    });
  }

  return {
    projectId: loaded.project.id,
    projectName: loaded.project.name,
    outputPath,
    byteSize: pdfBuffer.byteLength,
    pageCount,
    tagCount,
    templateId,
    themeId,
  };
}
