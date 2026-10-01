import { test, expect } from "@playwright/test";
import { TENANTS, login } from "./fixtures";
import * as path from "path";

const shopifyTenant = TENANTS.shopify;

test.describe("Shopify CSV Import", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, shopifyTenant.email, shopifyTenant.password);
  });

  test("upload Shopify CSV, see preview counts, confirm import, re-import shows zero duplicates", async ({
    page,
  }) => {
    await page.goto("/dashboard/import");
    await expect(page.getByTestId("import-page")).toBeVisible();

    const csvPath = path.join(
      process.cwd(),
      "src/fixtures/shopify-export-sample.csv"
    );

    const fileInput = page.getByTestId("csv-file-input");
    await fileInput.setInputFiles(csvPath);

    await expect(page.getByTestId("shopify-preview")).toBeVisible({
      timeout: 10000,
    });

    const productsCount = await page
      .getByTestId("products-count")
      .textContent();
    expect(parseInt(productsCount || "0", 10)).toBeGreaterThan(0);

    const variantsCount = await page
      .getByTestId("variants-count")
      .textContent();
    const variantsNum = parseInt(variantsCount || "0", 10);
    expect(variantsNum).toBeGreaterThan(0);

    await page.getByTestId("confirm-import-button").click();

    await expect(page.getByTestId("import-complete")).toBeVisible({
      timeout: 30000,
    });

    const tagsImported = await page.getByTestId("tags-imported").textContent();
    expect(parseInt(tagsImported || "0", 10)).toBeGreaterThan(0);

    const breakdown = await page.getByTestId("import-breakdown").textContent();
    expect(breakdown).toContain("new");

    await page.getByRole("button", { name: "Import More" }).click();

    await expect(page.getByTestId("upload-dropzone")).toBeVisible();

    await fileInput.setInputFiles(csvPath);

    await expect(page.getByTestId("shopify-preview")).toBeVisible({
      timeout: 10000,
    });

    await page.getByTestId("confirm-import-button").click();

    await expect(page.getByTestId("import-complete")).toBeVisible({
      timeout: 30000,
    });

    const secondBreakdown = await page
      .getByTestId("import-breakdown")
      .textContent();
    expect(secondBreakdown).toMatch(/\(0 new, \d+ updated\)/);
  });
});
