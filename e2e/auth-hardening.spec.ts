import { test, expect } from "@playwright/test";
import { TENANTS } from "./fixtures";
import { resetSeedUserPassword, setSeedUserMustChangePassword } from "./db-reset";

// One-time password flow: tenant:create flags the owner; until they pick their
// own password every dashboard route shows only the change-password screen.
const USER = TENANTS.spirits;
const ORIGINAL = USER.password;
const OWN = "e2e-Own-password-77";

test.describe.serial("Must change one-time password", () => {
  test.skip(!process.env.DATABASE_URL, "needs DATABASE_URL to flag and restore the seed user");

  test.beforeAll(async () => {
    await setSeedUserMustChangePassword(USER.email, true);
  });
  test.afterAll(async () => {
    await resetSeedUserPassword(USER.email, ORIGINAL); // also clears the flag
  });

  test("first sign-in is gated on choosing a new password", async ({ page }) => {
    await page.goto("/signin");
    await page.getByTestId("email-input").fill(USER.email);
    await page.getByTestId("password-input").fill(ORIGINAL);
    await page.getByTestId("signin-button").click();
    await page.waitForURL("/dashboard");

    await expect(page.getByTestId("must-change-password")).toBeVisible();
    await expect(page.getByTestId("dashboard")).toHaveCount(0);

    // Deep links are gated too.
    await page.goto("/dashboard/items");
    await expect(page.getByTestId("must-change-password")).toBeVisible();

    await page.getByTestId("current-password-input").fill(ORIGINAL);
    await page.getByTestId("new-password-input").fill(OWN);
    await page.getByTestId("confirm-password-input").fill(OWN);
    await page.getByTestId("change-password-button").click();
    // On success the form refreshes the layout, which drops the gate.
    await expect(page.getByTestId("must-change-password")).toHaveCount(0);

    await page.goto("/dashboard");
    await expect(page.getByTestId("dashboard")).toBeVisible();
    await expect(page.getByTestId("must-change-password")).toHaveCount(0);
  });
});

test.describe("CSRF origin check", () => {
  test("cross-origin POST to a mutating API route is refused", async ({ request }) => {
    const res = await request.post("/api/account/password", {
      headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
      data: { currentPassword: "x", newPassword: "yyyyyyyy", confirmPassword: "yyyyyyyy" },
    });
    expect(res.status()).toBe(403);
  });

  test("same-origin-less POST (non-browser) still reaches the route's own auth", async ({ request }) => {
    const res = await request.post("/api/account/password", {
      headers: { "Content-Type": "application/json" },
      data: {},
    });
    expect(res.status()).toBe(401);
  });
});
