import { test, expect } from "@playwright/test";
import { TENANTS, login, type TenantData } from "./fixtures";

const tenantIds = Object.keys(TENANTS);

for (const tenantId of tenantIds) {
  const tenant: TenantData = TENANTS[tenantId];

  test.describe(`Golden path: ${tenant.name} (${tenantId})`, () => {
    test.beforeEach(async ({ page }) => {
      await login(page, tenant.email, tenant.password);
    });

    test("catalog visible - brands and items count > 0", async ({ page }) => {
      const itemsCount = await page.getByTestId("items-count").textContent();
      expect(parseInt(itemsCount || "0", 10)).toBeGreaterThan(0);

      await page.getByTestId("items-card").click();
      await page.waitForURL("/dashboard/items");
      await expect(page.getByTestId("items-page")).toBeVisible();
      await expect(page.getByTestId("items-table")).toBeVisible();

      await page.goto("/dashboard/brands");
      await expect(page.getByTestId("brands-page")).toBeVisible();
      await expect(page.getByTestId("brands-table")).toBeVisible();
    });

    test(`open seeded project "${tenant.seededProject}" and preview renders tags`, async ({
      page,
    }) => {
      await page.getByTestId("projects-card").click();
      await page.waitForURL("/dashboard/projects");
      await expect(page.getByTestId("projects-page")).toBeVisible();

      const projectCard = page
        .getByTestId("projects-grid")
        .locator("div")
        .filter({ hasText: tenant.seededProject })
        .first();
      await expect(projectCard).toBeVisible();

      await projectCard.getByRole("link", { name: "View" }).click();
      await page.waitForURL(/\/dashboard\/projects\/[^/]+$/);

      await page.getByRole("link", { name: "Preview" }).click();
      await page.waitForURL(/\/dashboard\/projects\/[^/]+\/preview$/);

      await expect(page.getByTestId("project-preview")).toBeVisible();

      const tagCountText = await page
        .getByTestId("preview-tag-count")
        .textContent();
      expect(tagCountText).toMatch(/\d+ tags? · \d+ pages?/);

      const tagCountMatch = tagCountText?.match(/(\d+) tags?/);
      const tagCount = tagCountMatch ? parseInt(tagCountMatch[1], 10) : 0;
      expect(tagCount).toBeGreaterThan(0);
    });

    test("download PDF succeeds - application/pdf, non-trivial size, page count > 0", async ({
      page,
    }) => {
      await page.getByTestId("projects-card").click();
      await page.waitForURL("/dashboard/projects");

      const projectCard = page
        .getByTestId("projects-grid")
        .locator("div")
        .filter({ hasText: tenant.seededProject })
        .first();

      await projectCard.getByRole("link", { name: "View" }).click();
      await page.waitForURL(/\/dashboard\/projects\/[^/]+$/);

      await page.getByRole("link", { name: "Preview" }).click();
      await page.waitForURL(/\/dashboard\/projects\/[^/]+\/preview$/);

      const [download] = await Promise.all([
        page.waitForEvent("download"),
        page.getByTestId("generate-pdf-button").click(),
      ]);

      const path = await download.path();
      expect(path).toBeTruthy();

      const fs = await import("fs/promises");
      const stat = await fs.stat(path!);
      expect(stat.size).toBeGreaterThan(1000);

      const buffer = await fs.readFile(path!);
      const header = buffer.subarray(0, 5).toString("ascii");
      expect(header).toBe("%PDF-");

      const content = buffer.toString("binary");
      const pageMatches = content.match(/\/Type\s*\/Page[^s]/g);
      expect(pageMatches).toBeTruthy();
      expect(pageMatches!.length).toBeGreaterThan(0);
    });
  });
}
