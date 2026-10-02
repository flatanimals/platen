import { chromium, type Browser, type Page } from "playwright";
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
      // Playwright's default signal handlers close Chromium (and exit 130 on
      // SIGINT) the moment a signal arrives, killing the in-flight render.
      // The worker owns shutdown: it drains, then calls closeBrowser().
      // Playwright still kills the browser when the Node process exits.
      handleSIGINT: false,
      handleSIGTERM: false,
      handleSIGHUP: false,
    });
  }
  return browser;
}

/** Close the shared Chromium instance, if one was launched (worker shutdown). */
export async function closeBrowser(): Promise<void> {
  const b = browser;
  browser = null;
  if (b) await b.close();
}

const IMAGE_LOAD_TIMEOUT_MS = 30_000;

/**
 * Wait (bounded by `timeoutMs`) for every <img> on the page to settle. Any image
 * that errors, has naturalWidth === 0, or doesn't settle in time is replaced by
 * the tag's no-image fallback markup. Returns the failing URLs. Never throws for
 * a broken image: images never gate printing (product brief §8a).
 */
export async function settleImages(
  page: Page,
  timeoutMs: number = IMAGE_LOAD_TIMEOUT_MS
): Promise<string[]> {
  return (await page.evaluate(
      `(async () => {
        const timeoutMs = ${Math.max(0, Math.floor(timeoutMs))};
        const images = Array.from(document.querySelectorAll("img"));
        if (images.length === 0) return [];

        const startTime = Date.now();
        const failed = [];
        const failedEls = new Set();
        const markFailed = (img) => {
          failedEls.add(img);
          failed.push(img.src);
        };

        await Promise.all(
          images.map((img) => {
            return new Promise((resolveImg) => {
              const remainingTime = timeoutMs - (Date.now() - startTime);
              if (remainingTime <= 0) {
                if (!img.complete || img.naturalWidth === 0) {
                  markFailed(img);
                }
                resolveImg();
                return;
              }

              if (img.complete) {
                if (img.naturalWidth === 0) {
                  markFailed(img);
                }
                resolveImg();
                return;
              }

              let resolved = false;
              const timeout = setTimeout(() => {
                if (!resolved) {
                  resolved = true;
                  markFailed(img);
                  resolveImg();
                }
              }, remainingTime);

              img.addEventListener("load", () => {
                if (!resolved) {
                  resolved = true;
                  clearTimeout(timeout);
                  if (img.naturalWidth === 0) {
                    markFailed(img);
                  }
                  resolveImg();
                }
              });

              img.addEventListener("error", () => {
                if (!resolved) {
                  resolved = true;
                  clearTimeout(timeout);
                  markFailed(img);
                  resolveImg();
                }
              });
            });
          })
        );

        // Images never gate printing: swap each failed/timed-out image for
        // the markup the tag renders when it has no imageUrl.
        for (const img of failedEls) {
          const slot = img.closest("[data-image-slot]");
          const fallback = slot && slot.querySelector("template[data-image-fallback]");
          if (slot && fallback) {
            slot.replaceWith(fallback.content.cloneNode(true));
          } else {
            img.remove();
          }
        }

        return Array.from(new Set(failed));
      })()`
  )) as string[];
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

    // Use domcontentloaded for fast initial render - system fonts and inline styles
    // don't need network idle. Images are handled separately below.
    await page.setContent(html, {
      waitUntil: "domcontentloaded",
      timeout: IMAGE_LOAD_TIMEOUT_MS,
    });

    // Wait (bounded) for images to settle; broken or slow images are dropped
    // in favor of the tag's text fallback and the PDF still renders.
    const failedImages = await settleImages(page, IMAGE_LOAD_TIMEOUT_MS);
    for (const url of failedImages) {
      console.warn(
        `[pdf] Image failed to load; rendered tag without it (text fallback): ${url}`
      );
    }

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
  isColorPresetId,
  getAllColorPresets,
  getImageFallbackConfig,
} from "@/lib/templates/themes";
export type { TagTheme, TagColorTokens, ColorPreset, ImageFallbackConfig } from "@/lib/templates/themes";
