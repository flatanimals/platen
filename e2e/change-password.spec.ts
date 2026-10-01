import { test, expect, type Page } from "@playwright/test";
import { TENANTS, login, logout } from "./fixtures";
import { resetSeedUserPassword } from "./db-reset";

// Uses a seed user. The seeded demo123 is 7 characters, below the 8-character
// minimum for NEW passwords, so the UI can't change it back; afterAll resets
// the hash in the DB instead (bcrypt, like the seed), pass or fail, so the
// other specs still sign in with demo123. Needs DATABASE_URL (CI has it).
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

test.describe.serial("Change password", () => {
  test.skip(!process.env.DATABASE_URL, "needs DATABASE_URL to restore the seed password afterwards");

  test.afterAll(async () => {
    await resetSeedUserPassword(USER.email, ORIGINAL);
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

    // The 7-character demo password is below the minimum for a new password:
    // the form won't submit it (minLength) and the API rejects it.
    await changePassword(page, TEMP, ORIGINAL);
    expect(await page.getByTestId("new-password-input").evaluate((el: HTMLInputElement) => el.validity.tooShort)).toBe(true);
    await expect(page.getByTestId("change-password-success")).toHaveCount(0);
    const res = await page.request.post("/api/account/password", {
      data: { currentPassword: TEMP, newPassword: ORIGINAL, confirmPassword: ORIGINAL },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).fieldErrors.newPassword).toEqual(["Password must be at least 8 characters"]);
  });

  test("after the reset, the seeded password signs in again", async ({ page }) => {
    await resetSeedUserPassword(USER.email, ORIGINAL);
    await login(page, USER.email, ORIGINAL);
  });
});
