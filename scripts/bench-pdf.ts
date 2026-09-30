#!/usr/bin/env npx tsx
/**
 * PDF Generation Benchmark Script
 *
 * Measures wall time, peak RSS, and PDF size for various tag counts.
 * Uses the same code path as the production PDF generation.
 *
 * Usage:
 *   npm run bench:pdf
 *   npm run bench:pdf -- --tags=1000
 *   npm run bench:pdf -- --tags=1000,2500,5000
 */

import { chromium, type Browser, type BrowserContext } from "playwright";
import {
  generateMultiPageHTML,
  expandTagsByQuantity,
  type TagData,
} from "../src/lib/templates/html";
import {
  getDefaultTemplate,
  type ShelfTemplate,
} from "../src/lib/templates/registry";
import { DEFAULT_THEME_ID } from "../src/lib/templates/themes";

interface BenchmarkResult {
  tagCount: number;
  wallTimeMs: number;
  peakRssMb: number;
  pdfSizeKb: number;
  pageCount: number;
}

function generateSyntheticItems(count: number): TagData[] {
  const items: TagData[] = [];
  const brands = [
    "Valley Beverage",
    "Quick Mart",
    "Fresh Foods",
    "Premium Spirits",
    "Nature's Best",
    "Organic Valley",
    "Mountain Dew",
    "Coca-Cola",
  ];
  const packages = [
    "6-Pack",
    "12-Pack",
    "24-Pack",
    "Single",
    "Family Size",
    "1 Gallon",
    "2 Liter",
    "750ml",
  ];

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

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms.toFixed(0)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatSize(kb: number): string {
  if (kb < 1024) return `${kb.toFixed(1)}KB`;
  return `${(kb / 1024).toFixed(2)}MB`;
}

async function runBenchmark(
  tagCount: number,
  template: ShelfTemplate,
  browser: Browser
): Promise<BenchmarkResult> {
  const startRss = process.memoryUsage().rss;
  const startTime = performance.now();

  const items = generateSyntheticItems(tagCount);
  const expandedItems = expandTagsByQuantity(items);

  const context = await browser.newContext();
  const page = await context.newPage();

  let peakRss = startRss;

  try {
    const html = generateMultiPageHTML(expandedItems, template, `Benchmark ${tagCount}`, {
      themeId: DEFAULT_THEME_ID,
    });

    // Use domcontentloaded - matches production pdf.ts behavior
    await page.setContent(html, { waitUntil: "domcontentloaded" });

    const currentRss = process.memoryUsage().rss;
    if (currentRss > peakRss) peakRss = currentRss;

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

    const endTime = performance.now();
    const finalRss = process.memoryUsage().rss;
    if (finalRss > peakRss) peakRss = finalRss;

    const pageCount = Math.ceil(expandedItems.length / template.tagsPerSheet);

    return {
      tagCount,
      wallTimeMs: endTime - startTime,
      peakRssMb: (peakRss - startRss) / (1024 * 1024),
      pdfSizeKb: pdfBuffer.length / 1024,
      pageCount,
    };
  } finally {
    await page.close();
    await context.close();
  }
}

async function main() {
  const args = process.argv.slice(2);
  let tagCounts = [1000, 2500, 5000];

  for (const arg of args) {
    if (arg.startsWith("--tags=")) {
      const values = arg.replace("--tags=", "").split(",");
      tagCounts = values.map((v) => parseInt(v.trim(), 10)).filter((n) => !isNaN(n));
    }
  }

  console.log("╔════════════════════════════════════════════════════════════════╗");
  console.log("║             Platen PDF Generation Benchmark                    ║");
  console.log("╚════════════════════════════════════════════════════════════════╝\n");

  const template = getDefaultTemplate();
  console.log(`Template: ${template.name} (${template.tagsPerSheet} tags/sheet)\n`);

  console.log("Launching browser...");
  const browser = await chromium.launch({ headless: true });

  const results: BenchmarkResult[] = [];

  for (const tagCount of tagCounts) {
    console.log(`\nBenchmarking ${tagCount.toLocaleString()} tags...`);

    // Force GC if available to get cleaner memory measurements
    if (global.gc) {
      global.gc();
    }

    const result = await runBenchmark(tagCount, template, browser);
    results.push(result);

    console.log(`  Wall time:  ${formatDuration(result.wallTimeMs)}`);
    console.log(`  Peak RSS:   ${result.peakRssMb.toFixed(1)}MB`);
    console.log(`  PDF size:   ${formatSize(result.pdfSizeKb)}`);
    console.log(`  Pages:      ${result.pageCount}`);
  }

  await browser.close();

  console.log("\n╔════════════════════════════════════════════════════════════════╗");
  console.log("║                        Summary Table                           ║");
  console.log("╚════════════════════════════════════════════════════════════════╝\n");

  console.log("| Tags   | Wall Time | Peak RSS | PDF Size | Pages |");
  console.log("|--------|-----------|----------|----------|-------|");
  for (const r of results) {
    const tags = r.tagCount.toLocaleString().padStart(6);
    const time = formatDuration(r.wallTimeMs).padStart(9);
    const rss = `${r.peakRssMb.toFixed(1)}MB`.padStart(8);
    const size = formatSize(r.pdfSizeKb).padStart(8);
    const pages = String(r.pageCount).padStart(5);
    console.log(`| ${tags} | ${time} | ${rss} | ${size} | ${pages} |`);
  }

  console.log("\nBenchmark complete.");

  // Output JSON for CI/automation
  const jsonOutput = {
    timestamp: new Date().toISOString(),
    template: template.id,
    tagsPerSheet: template.tagsPerSheet,
    results: results.map((r) => ({
      tagCount: r.tagCount,
      wallTimeMs: Math.round(r.wallTimeMs),
      peakRssMb: Math.round(r.peakRssMb * 10) / 10,
      pdfSizeKb: Math.round(r.pdfSizeKb * 10) / 10,
      pageCount: r.pageCount,
    })),
  };

  console.log("\n--- JSON Output ---");
  console.log(JSON.stringify(jsonOutput, null, 2));
}

main().catch((error) => {
  console.error("Benchmark failed:", error);
  process.exit(1);
});
