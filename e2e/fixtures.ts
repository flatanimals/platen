import { test as base, expect, type Page } from "@playwright/test";

/**
 * Whether the server under test has self-serve signup ON (SIGNUP_ENABLED).
 * CI runs e2e against `npm run start` (NODE_ENV=production) without
 * SIGNUP_ENABLED, so the default expectation is OFF (invite-only). When running
 * e2e against `npm run dev` or a server started with SIGNUP_ENABLED=true, set
 * E2E_SIGNUP_ENABLED=true for the runner too.
 */
export const EXPECT_SIGNUP_ENABLED = /^(true|1|yes|on)$/i.test(
  (process.env.E2E_SIGNUP_ENABLED ?? "").trim()
);

export interface TenantData {
  email: string;
  password: string;
  name: string;
  useCase: string;
  seededProject: string;
}

export const TENANTS: Record<string, TenantData> = {
  beer: {
    email: "beer@demo.platen.app",
    password: "demo123",
    name: "Valley Beverage Distributors",
    useCase: "Beer wholesaler with retail accounts",
    seededProject: "Joe's Weekly Tags",
  },
  cstore: {
    email: "cstore@demo.platen.app",
    password: "demo123",
    name: "Quick Mart",
    useCase: "Independent convenience store",
    seededProject: "Weekly Sale Tags",
  },
  grocery: {
    email: "grocery@demo.platen.app",
    password: "demo123",
    name: "Fresh Valley Market",
    useCase: "Grocery store with departments",
    seededProject: "Weekly Ad Tags",
  },
  spirits: {
    email: "spirits@demo.platen.app",
    password: "demo123",
    name: "Premium Spirits Co",
    useCase: "Wine/spirits distributor",
    seededProject: "Downtown Liquors Shelf Tags",
  },
  shopify: {
    email: "shopify@demo.platen.app",
    password: "demo123",
    name: "Trendy Threads",
    useCase: "Shopify retailer (imported catalog)",
    seededProject: "Summer Sale Tags",
  },
};

export async function login(page: Page, email: string, password: string) {
  await page.goto("/signin");
  await page.getByTestId("email-input").fill(email);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("signin-button").click();
  await page.waitForURL("/dashboard");
  await expect(page.getByTestId("dashboard")).toBeVisible();
}

export async function logout(page: Page) {
  await page.goto("/api/auth/signout");
  await page.getByRole("button", { name: /sign out/i }).click();
  // Auth.js lands on "/" or "/signin" depending on callbackUrl; either way the
  // session must be gone.
  await page.waitForURL((url) => url.pathname === "/" || url.pathname === "/signin");
  await page.goto("/dashboard");
  await page.waitForURL(/\/signin/);
}

export const test = base.extend<{ tenant: TenantData }>({
  tenant: async ({}, use) => {
    await use(TENANTS.beer);
  },
});

export { expect };
