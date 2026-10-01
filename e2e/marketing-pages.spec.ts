import { test, expect } from "@playwright/test";
import { EXPECT_SIGNUP_ENABLED } from "./fixtures";

test.describe("Marketing Pages", () => {
  test.describe("Home Page (/)", () => {
    test("renders hero section with correct content", async ({ page }) => {
      await page.goto("/");
      
      await expect(page.locator("h1")).toContainText("Print-ready shelf tags from your catalog");
      await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
      if (EXPECT_SIGNUP_ENABLED) {
        await expect(page.getByRole("link", { name: "Try the demo" }).first()).toBeVisible();
      } else {
        // Invite-only soft launch: the self-serve "Try the demo" (/signup) CTA is hidden.
        await expect(page.getByRole("link", { name: "Try the demo" })).toHaveCount(0);
      }
    });

    test("renders who it's for section with links to skin pages", async ({ page }) => {
      await page.goto("/");
      
      await expect(page.getByRole("heading", { name: "Who it's for" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Shopify stores" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Distributors", exact: true })).toBeVisible();
    });

    test("renders live sample sheet section", async ({ page }) => {
      await page.goto("/");
      
      await expect(page.getByRole("heading", { name: "Real tag preview" })).toBeVisible();
    });

    test("renders how it works section", async ({ page }) => {
      await page.goto("/");
      
      await expect(page.getByRole("heading", { name: "How it works" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Data in" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Preview", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Print-ready PDF" })).toBeVisible();
    });

    test("renders tag truth section", async ({ page }) => {
      await page.goto("/");
      
      await expect(page.getByRole("heading", { name: "Tag truth" }).first()).toBeVisible();
      await expect(page.getByText("Correct price", { exact: true })).toBeVisible();
      await expect(page.getByText("Product identity", { exact: true })).toBeVisible();
      await expect(page.getByText("No internal IDs", { exact: true })).toBeVisible();
    });

    test("hero does not overflow on mobile viewport", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto("/");
      
      const hero = page.locator("section").first();
      const heroBox = await hero.boundingBox();
      expect(heroBox).toBeTruthy();
      if (heroBox) {
        expect(heroBox.width).toBeLessThanOrEqual(375);
      }
    });
  });

  test.describe("Shopify Page (/shopify)", () => {
    test("renders hero with correct content", async ({ page }) => {
      await page.goto("/shopify");
      
      await expect(page.locator("h1")).toContainText("Shelf tags from your Shopify prices");
      await expect(page.getByText("Change a price in Shopify. Print the tag. Done.")).toBeVisible();
    });

    test("renders shop domain input", async ({ page }) => {
      await page.goto("/shopify");
      
      await expect(page.getByPlaceholder("your-store")).toBeVisible();
      await expect(page.getByText(".myshopify.com")).toBeVisible();
    });

    test("renders trust line", async ({ page }) => {
      await page.goto("/shopify");
      
      await expect(page.getByText("Read-only. Platen never changes your products or prices.")).toBeVisible();
    });

    test("renders CSV alternative link", async ({ page }) => {
      await page.goto("/shopify");
      
      await expect(page.getByRole("link", { name: /Start with a product CSV export/i })).toBeVisible();
    });

    test("renders 3-step strip", async ({ page }) => {
      await page.goto("/shopify");
      
      await expect(page.getByRole("heading", { name: "Connect", exact: true })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Pick stores" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Print", exact: true })).toBeVisible();
    });

    test("validates shop domain input - too short", async ({ page }) => {
      await page.goto("/shopify");
      
      const input = page.getByPlaceholder("your-store");
      await input.fill("ab");
      
      await expect(page.getByText("Store name must be at least 3 characters")).toBeVisible();
    });

    test("validates shop domain input - valid domain", async ({ page }) => {
      await page.goto("/shopify");
      
      const input = page.getByPlaceholder("your-store");
      await input.fill("my-test-store");
      
      await expect(page.getByText("my-test-store.myshopify.com")).toBeVisible();
    });

    test("hero does not overflow on mobile viewport", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto("/shopify");
      
      const hero = page.locator("section").first();
      const heroBox = await hero.boundingBox();
      expect(heroBox).toBeTruthy();
      if (heroBox) {
        expect(heroBox.width).toBeLessThanOrEqual(375);
      }
    });
  });

  test.describe("Shopify Page - Feature Flag Degradation", () => {
    test("shows coming soon message when Shopify is disabled", async ({ page }) => {
      await page.goto("/shopify");
      
      const comingSoon = page.getByTestId("shopify-coming-soon");
      await expect(comingSoon).toBeVisible();
      await expect(comingSoon).toContainText("Shopify app coming soon");
      await expect(comingSoon).toContainText("Start with a CSV export");
    });

    test("Connect button is disabled when Shopify is disabled", async ({ page }) => {
      await page.goto("/shopify");
      
      const comingSoonButton = page.getByRole("button", { name: "Coming soon" });
      await expect(comingSoonButton).toBeVisible();
      await expect(comingSoonButton).toBeDisabled();
    });
  });

  test.describe("Distributors Page (/distributors)", () => {
    test("renders hero with correct content", async ({ page }) => {
      await page.goto("/distributors");
      
      await expect(page.locator("h1")).toContainText("The print press for the warehouse");
      await expect(page.getByText("Price book in. Account print run out.")).toBeVisible();
    });

    test("renders what Platen does section with ops vocabulary", async ({ page }) => {
      await page.goto("/distributors");
      
      await expect(page.getByRole("heading", { name: /Catalog in. Tags out/i })).toBeVisible();
      await expect(page.getByText("Import your price book")).toBeVisible();
      await expect(page.getByText("Select the account")).toBeVisible();
      await expect(page.getByText("Generate the print run")).toBeVisible();
    });

    test("renders live sample sheet section", async ({ page }) => {
      await page.goto("/distributors");
      
      await expect(page.getByRole("heading", { name: "Preview before print" })).toBeVisible();
    });

    test("renders 3-step strip with ops vocabulary", async ({ page }) => {
      await page.goto("/distributors");
      
      await expect(page.getByRole("heading", { name: "Price book in" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Print-ready PDF" })).toBeVisible();
    });

    test("renders what we are / aren't section", async ({ page }) => {
      await page.goto("/distributors");
      
      await expect(page.getByRole("heading", { name: "What Platen is" })).toBeVisible();
      await expect(page.getByText("Multi-tenant SaaS for account print runs")).toBeVisible();
      await expect(page.getByText("Beside your ERP, not inside it")).toBeVisible();
    });

    test("renders tag truth section with ops vocabulary", async ({ page }) => {
      await page.goto("/distributors");
      
      await expect(page.getByRole("heading", { name: "Tag truth" })).toBeVisible();
      await expect(page.getByText("Account price", { exact: true })).toBeVisible();
      await expect(page.getByText("Brand · Package · Item", { exact: true })).toBeVisible();
    });

    test("hero does not overflow on mobile viewport", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 667 });
      await page.goto("/distributors");
      
      const hero = page.locator("section").first();
      const heroBox = await hero.boundingBox();
      expect(heroBox).toBeTruthy();
      if (heroBox) {
        expect(heroBox.width).toBeLessThanOrEqual(375);
      }
    });
  });

  test.describe("Navigation", () => {
    test("navigation links work from home page", async ({ page }) => {
      await page.goto("/");
      
      await page.getByRole("navigation").getByRole("link", { name: "For Shopify" }).click();
      await expect(page).toHaveURL("/shopify");
      
      await page.getByRole("navigation").getByRole("link", { name: "For Distributors" }).click();
      await expect(page).toHaveURL("/distributors");
      
      await page.getByRole("link", { name: "Platen home" }).click();
      await expect(page).toHaveURL("/");
    });
  });
});
