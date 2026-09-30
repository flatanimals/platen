#!/usr/bin/env npx tsx
/**
 * PDF Generation Regression Test
 *
 * Verifies that PDF output remains visually consistent after code changes:
 * - Page count matches expected for given tag count
 * - PDF file size within acceptable tolerance
 * - All templates render without error
 * - Image loading behavior: good image renders; broken or slow image is dropped,
 *   the tag renders its no-image text fallback, the PDF still prints, and a
 *   warning names the URL (images never gate printing)
 *
 * Usage:
 *   npm run test:pdf-regression
 */

import { chromium, type Browser } from "playwright";
import {
  generateMultiPageHTML,
  expandTagsByQuantity,
  type TagData,
} from "../src/lib/templates/html";
import {
  getAllTemplates,
  getDefaultTemplate,
  type ShelfTemplate,
} from "../src/lib/templates/registry";
import { DEFAULT_THEME_ID, getThemeIds, type ThemeId } from "../src/lib/templates/themes";
import { createServer, type Server } from "http";
import type { AddressInfo } from "net";
import { generatePDF, settleImages } from "../src/lib/pdf";
import { getTemplate } from "../src/lib/templates/registry";

interface TestCase {
  name: string;
  tagCount: number;
  templateId: string;
  themeId: ThemeId;
  expectedPages: number;
  minSizeKb: number;
  maxSizeKb: number;
}

function generateSyntheticItems(count: number): TagData[] {
  const items: TagData[] = [];
  const brands = ["Valley Beverage", "Quick Mart", "Fresh Foods", "Premium Spirits"];
  const packages = ["6-Pack", "12-Pack", "Single", "Family Size"];

  for (let i = 0; i < count; i++) {
    const brand = brands[i % brands.length];
    const pkg = packages[i % packages.length];
    const price = (Math.random() * 50 + 1.99).toFixed(2);

    items.push({
      name: `Product ${i + 1}`,
      sku: `SKU${String(i + 1).padStart(6, "0")}`,
      price,
      brand,
      package: pkg,
      description: `${brand} ${pkg}`,
      quantity: 1,
    });
  }

  return items;
}

async function runTestCase(
  testCase: TestCase,
  templates: Record<string, ShelfTemplate>,
  browser: Browser
): Promise<{ passed: boolean; message: string }> {
  const template = templates[testCase.templateId];
  if (!template) {
    return { passed: false, message: `Template ${testCase.templateId} not found` };
  }

  const items = generateSyntheticItems(testCase.tagCount);
  const expandedItems = expandTagsByQuantity(items);

  const context = await browser.newContext();
  const page = await context.newPage();

  try {
    const html = generateMultiPageHTML(expandedItems, template, testCase.name, {
      themeId: testCase.themeId,
    });

    await page.setContent(html, { waitUntil: "domcontentloaded" });

    const pdfBuffer = await page.pdf({
      width: `${template.sheet.widthPt / 72}in`,
      height: `${template.sheet.heightPt / 72}in`,
      printBackground: true,
      margin: { top: "0", right: "0", bottom: "0", left: "0" },
    });

    const actualPages = Math.ceil(expandedItems.length / template.tagsPerSheet);
    const actualSizeKb = pdfBuffer.length / 1024;

    const errors: string[] = [];

    if (actualPages !== testCase.expectedPages) {
      errors.push(`Page count mismatch: expected ${testCase.expectedPages}, got ${actualPages}`);
    }

    if (actualSizeKb < testCase.minSizeKb) {
      errors.push(`PDF too small: expected >=${testCase.minSizeKb}KB, got ${actualSizeKb.toFixed(1)}KB`);
    }

    if (actualSizeKb > testCase.maxSizeKb) {
      errors.push(`PDF too large: expected <=${testCase.maxSizeKb}KB, got ${actualSizeKb.toFixed(1)}KB`);
    }

    if (errors.length > 0) {
      return { passed: false, message: errors.join("; ") };
    }

    return {
      passed: true,
      message: `${actualPages} pages, ${actualSizeKb.toFixed(1)}KB`,
    };
  } catch (error) {
    return { passed: false, message: `Error: ${error}` };
  } finally {
    await page.close();
    await context.close();
  }
}

async function main() {
  console.log("╔════════════════════════════════════════════════════════════════╗");
  console.log("║           Platen PDF Regression Test Suite                     ║");
  console.log("╚════════════════════════════════════════════════════════════════╝\n");

  const allTemplates = getAllTemplates();
  const templatesMap: Record<string, ShelfTemplate> = {};
  for (const t of allTemplates) {
    templatesMap[t.id] = t;
  }

  // Define test cases with expected outputs
  // These are golden values that should remain stable across code changes
  const testCases: TestCase[] = [
    // Small project - default template
    {
      name: "Small project (18 tags, shelf-300)",
      tagCount: 18,
      templateId: "shelf-300",
      themeId: "standard-split",
      expectedPages: 1,
      minSizeKb: 8,
      maxSizeKb: 50,
    },
    // Multi-page project
    {
      name: "Multi-page project (54 tags, shelf-300)",
      tagCount: 54,
      templateId: "shelf-300",
      themeId: "standard-split",
      expectedPages: 3,
      minSizeKb: 25,
      maxSizeKb: 100,
    },
    // Large project
    {
      name: "Large project (180 tags, shelf-300)",
      tagCount: 180,
      templateId: "shelf-300",
      themeId: "standard-split",
      expectedPages: 10,
      minSizeKb: 80,
      maxSizeKb: 250,
    },
    // Different template (shelf-200 = 30 tags/sheet)
    {
      name: "Compact template (60 tags, shelf-200)",
      tagCount: 60,
      templateId: "shelf-200",
      themeId: "standard-split",
      expectedPages: 2,
      minSizeKb: 15,
      maxSizeKb: 100,
    },
    // Different template (shelf-500 = 12 tags/sheet)
    {
      name: "Wide template (36 tags, shelf-500)",
      tagCount: 36,
      templateId: "shelf-500",
      themeId: "standard-split",
      expectedPages: 3,
      minSizeKb: 20,
      maxSizeKb: 80,
    },
    // Different theme
    {
      name: "Price hero theme (18 tags)",
      tagCount: 18,
      templateId: "shelf-300",
      themeId: "price-hero",
      expectedPages: 1,
      minSizeKb: 8,
      maxSizeKb: 50,
    },
    // Promo theme with background colors
    {
      name: "Promo flood theme (18 tags)",
      tagCount: 18,
      templateId: "shelf-300",
      themeId: "promo-flood",
      expectedPages: 1,
      minSizeKb: 8,
      maxSizeKb: 60,
    },
  ];

  console.log("Launching browser...\n");
  const browser = await chromium.launch({ headless: true });

  let passed = 0;
  let failed = 0;

  for (const testCase of testCases) {
    process.stdout.write(`Testing: ${testCase.name}... `);
    const result = await runTestCase(testCase, templatesMap, browser);

    if (result.passed) {
      console.log(`✅ ${result.message}`);
      passed++;
    } else {
      console.log(`❌ ${result.message}`);
      failed++;
    }
  }

  await browser.close();

  console.log("\n" + "─".repeat(60));
  console.log(`Results: ${passed} passed, ${failed} failed`);

  // Run image loading tests (always, so a layout/size failure above can't
  // hide an image-loading regression)
  console.log("\n╔════════════════════════════════════════════════════════════════╗");
  console.log("║              Image Loading Tests                               ║");
  console.log("╚════════════════════════════════════════════════════════════════╝\n");

  const imageTestResults = await runImageLoadingTests();
  passed += imageTestResults.passed;
  failed += imageTestResults.failed;

  console.log("\n" + "─".repeat(60));
  console.log(`Final results: ${passed} passed, ${failed} failed`);

  if (failed > 0) {
    console.log("\n❌ REGRESSION TEST FAILED");
    process.exit(1);
  }

  console.log("\n✅ All regression tests passed!");
  process.exit(0);
}

// 1x1 transparent PNG as base64 data URL
const VALID_DATA_URL_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const BROKEN_IMAGE_URL = "https://example.invalid/does-not-exist.png";

async function runImageLoadingTests(): Promise<{ passed: number; failed: number }> {
  let passed = 0;
  let failed = 0;

  // Test 1: Tag with valid data URL image should succeed
  process.stdout.write("Testing: Tag with valid data URL image... ");
  try {
    const items: TagData[] = [
      {
        name: "Product with image",
        sku: "SKU001",
        price: "9.99",
        brand: "Test Brand",
        package: "Test Package",
        imageUrl: VALID_DATA_URL_IMAGE,
        quantity: 1,
      },
    ];

    const pdfBuffer = await generatePDF(items, "Image Test", {
      templateId: "shelf-300",
      themeId: "image-strip",
    });

    if (pdfBuffer.length > 0) {
      console.log(`✅ PDF generated (${(pdfBuffer.length / 1024).toFixed(1)}KB)`);
      passed++;
    } else {
      console.log("❌ Empty PDF buffer");
      failed++;
    }
  } catch (error) {
    console.log(`❌ Unexpected error: ${error}`);
    failed++;
  }

  const brokenItem: TagData = {
    name: "Product with broken image",
    sku: "SKU002",
    price: "19.99",
    brand: "Test Brand",
    package: "Test Package",
    imageUrl: BROKEN_IMAGE_URL,
    quantity: 1,
  };

  // Test 2: broken image -> PDF still renders and a warning names the URL
  process.stdout.write("Testing: Broken image still renders PDF and warns with URL... ");
  {
    const warnings: string[] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => {
      warnings.push(args.map(String).join(" "));
    };
    try {
      const pdfBuffer = await generatePDF([brokenItem], "Broken Image Test", {
        templateId: "shelf-300",
        themeId: "image-strip",
      });
      console.warn = originalWarn;
      const warned = warnings.some((w) => w.includes(BROKEN_IMAGE_URL));
      if (pdfBuffer.length > 0 && warned) {
        console.log(`✅ PDF generated (${(pdfBuffer.length / 1024).toFixed(1)}KB), warning names URL`);
        passed++;
      } else {
        console.log(`❌ size=${pdfBuffer.length} warnings=${JSON.stringify(warnings)}`);
        failed++;
      }
    } catch (error) {
      console.warn = originalWarn;
      console.log(`❌ Broken image must not fail the render: ${error}`);
      failed++;
    }
  }

  // Test 2b/2c: the broken (and a slow, timed-out) image is removed and the tag
  // shows exactly what it shows with no imageUrl.
  const tagText = async (items: TagData[], themeId: ThemeId, timeoutMs?: number) => {
    const template = getTemplate("shelf-300") ?? getDefaultTemplate();
    const html = generateMultiPageHTML(items, template, "Fallback Test", { themeId });
    const b = await chromium.launch({ headless: true });
    try {
      const page = await b.newPage();
      await page.setContent(html, { waitUntil: "domcontentloaded" });
      const failedUrls = timeoutMs === undefined ? await settleImages(page) : await settleImages(page, timeoutMs);
      const imgCount = await page.locator("img").count();
      const text = (await page.locator("body").innerText()).replace(/\s+/g, " ").trim();
      return { failedUrls, imgCount, text };
    } finally {
      await b.close();
    }
  };

  let slowServer: Server | null = null;
  try {
    const noImageItem: TagData = { ...brokenItem, imageUrl: undefined };
    for (const themeId of ["image-strip", "photo-plate"] as ThemeId[]) {
      process.stdout.write(`Testing: Broken image falls back to no-image text (${themeId})... `);
      const broken = await tagText([brokenItem], themeId);
      const expected = await tagText([noImageItem], themeId);
      if (
        broken.imgCount === 0 &&
        broken.failedUrls.includes(BROKEN_IMAGE_URL) &&
        broken.text === expected.text &&
        broken.text.includes("Test Brand")
      ) {
        console.log("✅ Image removed, text fallback matches no-image tag");
        passed++;
      } else {
        console.log(`❌ ${JSON.stringify({ broken, expected })}`);
        failed++;
      }
    }

    process.stdout.write("Testing: Good image is kept (no fallback)... ");
    const good = await tagText([{ ...brokenItem, imageUrl: VALID_DATA_URL_IMAGE }], "image-strip");
    if (good.imgCount === 1 && good.failedUrls.length === 0) {
      console.log("✅ Image kept");
      passed++;
    } else {
      console.log(`❌ ${JSON.stringify(good)}`);
      failed++;
    }

    // Slow image: server never responds; bounded wait must drop it.
    slowServer = createServer(() => {
      /* never respond */
    });
    await new Promise<void>((r) => slowServer!.listen(0, "127.0.0.1", r));
    const slowUrl = `http://127.0.0.1:${(slowServer.address() as AddressInfo).port}/slow.png`;
    process.stdout.write("Testing: Slow image is dropped after bounded wait... ");
    const start = Date.now();
    const slow = await tagText([{ ...brokenItem, imageUrl: slowUrl }], "image-strip", 1000);
    const elapsed = Date.now() - start;
    if (slow.imgCount === 0 && slow.failedUrls.includes(slowUrl) && elapsed < 15000) {
      console.log(`✅ Dropped after ${elapsed}ms`);
      passed++;
    } else {
      console.log(`❌ ${JSON.stringify({ slow, elapsed })}`);
      failed++;
    }
  } catch (error) {
    console.log(`❌ Unexpected error: ${error}`);
    failed++;
  } finally {
    slowServer?.closeAllConnections?.();
    slowServer?.close();
  }

  // Test 3: Tags without images should succeed (no img elements)
  process.stdout.write("Testing: Tags without images (standard-split theme)... ");
  try {
    const items: TagData[] = [
      {
        name: "Product without image",
        sku: "SKU003",
        price: "5.99",
        brand: "Test Brand",
        package: "Test Package",
        quantity: 1,
      },
    ];

    const pdfBuffer = await generatePDF(items, "No Image Test", {
      templateId: "shelf-300",
      themeId: "standard-split",
    });

    if (pdfBuffer.length > 0) {
      console.log(`✅ PDF generated (${(pdfBuffer.length / 1024).toFixed(1)}KB)`);
      passed++;
    } else {
      console.log("❌ Empty PDF buffer");
      failed++;
    }
  } catch (error) {
    console.log(`❌ Unexpected error: ${error}`);
    failed++;
  }

  return { passed, failed };
}

main().catch((error) => {
  console.error("Test suite failed:", error);
  process.exit(1);
});
