#!/usr/bin/env npx tsx
/**
 * Sanity check script to verify PDF generation works with fixed unit format.
 * Tests that Playwright's page.pdf() accepts inches instead of points.
 */

import { chromium } from "playwright";

async function testPdfGeneration() {
  console.log("Testing PDF generation with inches unit format...\n");

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();

  const testCases = [
    { name: "Letter Landscape (792pt × 612pt)", widthPt: 792, heightPt: 612 },
    { name: "Letter Portrait (612pt × 792pt)", widthPt: 612, heightPt: 792 },
  ];

  for (const { name, widthPt, heightPt } of testCases) {
    console.log(`Testing: ${name}`);
    console.log(`  Points: ${widthPt}pt × ${heightPt}pt`);
    console.log(`  Inches: ${widthPt / 72}in × ${heightPt / 72}in`);

    try {
      await page.setContent("<html><body><h1>Test PDF</h1></body></html>");
      
      const pdfBuffer = await page.pdf({
        width: `${widthPt / 72}in`,
        height: `${heightPt / 72}in`,
        printBackground: true,
        margin: { top: "0", right: "0", bottom: "0", left: "0" },
      });

      console.log(`  ✓ PDF generated successfully (${pdfBuffer.length} bytes)\n`);
    } catch (error) {
      console.error(`  ✗ PDF generation failed: ${error}\n`);
      process.exit(1);
    }
  }

  await browser.close();
  console.log("All tests passed! PDF generation works with inches unit format.");
}

testPdfGeneration().catch((error) => {
  console.error("Test failed:", error);
  process.exit(1);
});
