import { chromium } from "playwright";

const BASE_URL = "http://localhost:3847";
const OUTPUT_DIR = "/opt/cursor/artifacts/screenshots";

interface ScreenshotConfig {
  name: string;
  path: string;
  viewports: { width: number; height: number; suffix: string }[];
}

const PAGES: ScreenshotConfig[] = [
  {
    name: "home",
    path: "/",
    viewports: [
      { width: 1440, height: 900, suffix: "desktop" },
      { width: 390, height: 844, suffix: "mobile" },
    ],
  },
  {
    name: "shopify",
    path: "/shopify",
    viewports: [
      { width: 1440, height: 900, suffix: "desktop" },
      { width: 390, height: 844, suffix: "mobile" },
    ],
  },
  {
    name: "distributors",
    path: "/distributors",
    viewports: [
      { width: 1440, height: 900, suffix: "desktop" },
      { width: 390, height: 844, suffix: "mobile" },
    ],
  },
];

async function captureScreenshots() {
  const browser = await chromium.launch();

  for (const pageConfig of PAGES) {
    for (const viewport of pageConfig.viewports) {
      const context = await browser.newContext({
        viewport: { width: viewport.width, height: viewport.height },
      });
      const page = await context.newPage();

      console.log(`Capturing ${pageConfig.name} at ${viewport.suffix}...`);
      
      await page.goto(`${BASE_URL}${pageConfig.path}`, { waitUntil: "networkidle" });
      
      await page.waitForTimeout(1000);

      await page.screenshot({
        path: `${OUTPUT_DIR}/${pageConfig.name}-${viewport.suffix}.png`,
        fullPage: true,
      });

      await context.close();
    }
  }

  await browser.close();
  console.log("Screenshots captured successfully!");
}

captureScreenshots().catch(console.error);
