import { chromium, type Browser } from "playwright";
import {
  generateMultiPageHTML,
  expandTagsByQuantity,
  type TagData,
} from "@/lib/templates/html";
import {
  getTemplate,
  getDefaultTemplate,
  DEFAULT_TEMPLATE_ID,
  type ShelfTemplate,
} from "@/lib/templates/registry";
import {
  type ThemeId,
  DEFAULT_THEME_ID,
  getTheme,
  getDefaultTheme,
  getAllThemes,
  getThemeIds,
} from "@/lib/templates/themes";

let browser: Browser | null = null;

async function getBrowser(): Promise<Browser> {
  if (!browser) {
    browser = await chromium.launch({
      headless: true,
    });
  }
  return browser;
}

export interface GeneratePDFOptions {
  templateId?: string;
  themeId?: ThemeId;
}

export async function generatePDF(
  items: TagData[],
  projectName: string,
  options: GeneratePDFOptions = {}
): Promise<Buffer> {
  const { templateId = DEFAULT_TEMPLATE_ID, themeId = DEFAULT_THEME_ID } = options;
  const template = getTemplate(templateId) ?? getDefaultTemplate();

  const expandedItems = expandTagsByQuantity(items);

  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    const html = generateMultiPageHTML(expandedItems, template, projectName, { themeId });
    await page.setContent(html, { waitUntil: "networkidle" });

    const pdfBuffer = await page.pdf({
      width: `${template.sheet.widthPt / 72}in`,
      height: `${template.sheet.heightPt / 72}in`,
      printBackground: true,
      margin: {
        top: "0",
        right: "0",
        bottom: "0",
        left: "0",
      },
    });

    return Buffer.from(pdfBuffer);
  } finally {
    await page.close();
  }
}

export { type TagData } from "@/lib/templates/html";
export { getTemplate, getDefaultTemplate, getAllTemplates, getTemplateIds, DEFAULT_TEMPLATE_ID } from "@/lib/templates/registry";
export type { ShelfTemplate } from "@/lib/templates/registry";
export {
  type ThemeId,
  DEFAULT_THEME_ID,
  getTheme,
  getDefaultTheme,
  getAllThemes,
  getThemeIds,
  type ColorPresetId,
  getColorPreset,
  getAllColorPresets,
  getImageFallbackConfig,
} from "@/lib/templates/themes";
export type { TagTheme, TagColorTokens, ColorPreset, ImageFallbackConfig } from "@/lib/templates/themes";
