import { test, expect, type Browser, type Page } from "@playwright/test";
import { TENANTS, login, logout } from "./fixtures";

// Uses a seed user and puts its password back at the end (and in afterAll if
// the test died mid-way), so the other specs still sign in with demo123.
const USER = TENANTS.cstore;
const ORIGINAL = USER.password;
const TEMP = "e2e-Changed-pw-42";

async function changePassword(page: Page, current: string, next: string) {
  await page.goto("/dashboard/account");
  await expect(page.getByTestId("change-password-form")).toBeVisible();
  await page.getByTestId("current-password-input").fill(current);
  await page.getByTestId("new-password-input").fill(next);
  await page.getByTestId("confirm-password-input").fill(next);
  await page.getByTestId("change-password-button").click();
}

async function expectSignInFails(page: Page, email: string, password: string) {
  await page.goto("/signin");
  await page.getByTestId("email-input").fill(email);
  await page.getByTestId("password-input").fill(password);
  await page.getByTestId("signin-button").click();
  await expect(page.getByText("Invalid email or password")).toBeVisible();
  await expect(page).toHaveURL(/\/signin/);
}

/** If TEMP still works, put ORIGINAL back. No-op when the password is already ORIGINAL. */
async function restoreOriginalPassword(browser: Browser, baseURL: string | undefined) {
  const ctx = await browser.newContext({ baseURL });
  const page = await ctx.newPage();
  try {
    await page.goto("/signin");
    await page.getByTestId("email-input").fill(USER.email);
    await page.getByTestId("password-input").fill(TEMP);
    await page.getByTestId("signin-button").click();
    const landed = await page
      .waitForURL("/dashboard", { timeout: 10_000 })
      .then(() => true)
      .catch(() => false);
    if (landed) {
      await changePassword(page, TEMP, ORIGINAL);
      await expect(page.getByTestId("change-password-success")).toBeVisible();
    }
  } finally {
    await ctx.close();
  }
}

test.describe.serial("Change password", () => {
  test.afterAll(async ({ browser, baseURL }) => {
    await restoreOriginalPassword(browser, baseURL);
  });

  test("signed-in user changes password; old one stops working", async ({ page, browser, baseURL }) => {
    // A second, independent session for the same user (e.g. another device).
    const otherCtx = await browser.newContext({ baseURL });
    const other = await otherCtx.newPage();
    await login(other, USER.email, ORIGINAL);

    // Find the page from the signed-in nav.
    await login(page, USER.email, ORIGINAL);
    await page.getByTestId("nav-account").click();
    await page.waitForURL("/dashboard/account");
    await expect(page.getByTestId("account-page")).toBeVisible();

    // Wrong current password -> generic error, nothing changes.
    await changePassword(page, "not-my-password", TEMP);
    await expect(page.getByTestId("change-password-error")).toContainText("Check your current password");

    // Confirmation mismatch is caught before submit.
    await page.getByTestId("current-password-input").fill(ORIGINAL);
    await page.getByTestId("new-password-input").fill(TEMP);
    await page.getByTestId("confirm-password-input").fill(TEMP + "x");
    await page.getByTestId("change-password-button").click();
    await expect(page.getByTestId("confirmPassword-error")).toHaveText("Passwords do not match");

    // Real change.
    await changePassword(page, ORIGINAL, TEMP);
    await expect(page.getByTestId("change-password-success")).toBeVisible();

    // This session survives (re-issued)...
    await page.goto("/dashboard");
    await expect(page.getByTestId("dashboard")).toBeVisible();

    // ...the other session does not.
    await other.goto("/dashboard");
    await other.waitForURL(/\/signin/);
    await otherCtx.close();

    // Sign out, new password works, old one fails.
    await logout(page);
    await expectSignInFails(page, USER.email, ORIGINAL);
    await login(page, USER.email, TEMP);

    // Restore so the rest of the suite keeps using demo123.
    await changePassword(page, TEMP, ORIGINAL);
    await expect(page.getByTestId("change-password-success")).toBeVisible();
    await logout(page);
    await login(page, USER.email, ORIGINAL);
  });
});
