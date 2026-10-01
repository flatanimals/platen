import { test, expect } from "@playwright/test";
import { EXPECT_SIGNUP_ENABLED } from "./fixtures";

/**
 * SIGNUP_ENABLED gate (invite-only soft launch). Expectations follow the
 * server's mode; see EXPECT_SIGNUP_ENABLED in ./fixtures. CI runs with the
 * production default, so CI asserts the OFF branch.
 */
test.describe("Self-serve signup gate", () => {
  test.describe("signup OFF (default under next start)", () => {
    test.skip(EXPECT_SIGNUP_ENABLED, "server runs with signup enabled");

    test("/signup shows the invite-only message instead of the form", async ({ page }) => {
      await page.goto("/signup");
      await expect(page.getByTestId("signup-invite-only")).toContainText(
        "Platen is invite-only right now"
      );
      await expect(page.getByLabel("Business Name")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Create Account" })).toHaveCount(0);
    });

    test("/signin has no Sign up link", async ({ page }) => {
      await page.goto("/signin");
      await expect(page.getByTestId("signin-button")).toBeVisible();
      await expect(page.getByRole("link", { name: "Sign up" })).toHaveCount(0);
      await expect(page.getByTestId("signin-invite-only")).toBeVisible();
    });

    test("POST /api/auth/signup returns 403 signup_disabled", async ({ request }) => {
      const res = await request.post("/api/auth/signup", {
        data: {
          email: `e2e-blocked-${Date.now()}@example.com`,
          password: "secret123",
          name: "Blocked",
          accountName: "Blocked Store",
        },
      });
      expect(res.status()).toBe(403);
      expect(await res.json()).toMatchObject({ code: "signup_disabled" });
    });
  });

  test.describe("signup ON", () => {
    test.skip(!EXPECT_SIGNUP_ENABLED, "server runs with signup disabled");

    test("/signup shows the form and /signin links to it", async ({ page }) => {
      await page.goto("/signup");
      await expect(page.getByRole("button", { name: "Create Account" })).toBeVisible();
      await page.goto("/signin");
      await expect(page.getByRole("link", { name: "Sign up" })).toBeVisible();
    });
  });
});
