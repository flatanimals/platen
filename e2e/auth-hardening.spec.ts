import { test, expect, type Page } from "@playwright/test";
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

    // ...and so is the JSON API, with the same session.
    await expectApiGated(page);

    await page.getByTestId("current-password-input").fill(ORIGINAL);
    await page.getByTestId("new-password-input").fill(OWN);
    await page.getByTestId("confirm-password-input").fill(OWN);
    await page.getByTestId("change-password-button").click();
    // On success the form refreshes the layout, which drops the gate.
    await expect(page.getByTestId("must-change-password")).toHaveCount(0);

    await page.goto("/dashboard");
    await expect(page.getByTestId("dashboard")).toBeVisible();
    await expect(page.getByTestId("must-change-password")).toHaveCount(0);

    // The re-issued session is no longer gated.
    expect((await page.request.get("/api/items")).status()).toBe(200);
    expect((await page.request.get("/api/account")).status()).toBe(200);
  });

  test("a flagged user can still sign out", async ({ page }) => {
    await setSeedUserMustChangePassword(USER.email, true);
    await page.goto("/signin");
    await page.getByTestId("email-input").fill(USER.email);
    await page.getByTestId("password-input").fill(OWN);
    await page.getByTestId("signin-button").click();
    await page.waitForURL("/dashboard");
    await expect(page.getByTestId("must-change-password")).toBeVisible();
    expect((await page.request.get("/api/items")).status()).toBe(403);

    const { csrfToken } = await (await page.request.get("/api/auth/csrf")).json();
    const out = await page.request.post("/api/auth/signout", {
      form: { csrfToken, callbackUrl: "/signin" },
      maxRedirects: 0,
    });
    expect(out.status()).toBeLessThan(400);
    expect(await (await page.request.get("/api/auth/session")).json()).toBeNull();
    // Signed out: the route's own auth answers now, not the gate.
    expect((await page.request.get("/api/items")).status()).toBe(401);
  });
});

/** While must_change_password is set: every data route is a 403 with the code; the exempt ones are not. */
async function expectApiGated(page: Page) {
  const ID = "6fc75536-7e6c-4a18-bdd4-1c2169a96b14";
  const blocked: [string, string, unknown?][] = [
    ["GET", "/api/items"],
    ["GET", "/api/projects"],
    ["GET", "/api/brands"],
    ["GET", "/api/customers"],
    ["GET", "/api/account"],
    ["GET", `/api/projects/${ID}/pdf`],
    ["POST", "/api/projects", { name: "should not exist" }],
    ["PATCH", `/api/items/${ID}`, { name: "x" }],
    ["DELETE", `/api/brands/${ID}`],
  ];
  for (const [method, path, data] of blocked) {
    const res = await page.request.fetch(path, {
      method,
      headers: data === undefined ? undefined : { "Content-Type": "application/json" },
      data: data === undefined ? undefined : JSON.stringify(data),
    });
    expect(res.status(), `${method} ${path}`).toBe(403);
    expect((await res.json()).code, `${method} ${path}`).toBe("must_change_password");
  }
  expect((await page.request.get("/api/health")).status()).toBe(200);
  const session = await page.request.get("/api/auth/session");
  expect(session.status()).toBe(200);
  expect((await session.json())?.user?.email).toBe(USER.email);
  expect((await page.request.get("/api/auth/csrf")).status()).toBe(200);
  // The password route itself is reachable (its own validation answers).
  const pw = await page.request.post("/api/account/password", {
    headers: { "Content-Type": "application/json" },
    data: JSON.stringify({}),
  });
  expect(pw.status()).toBe(400);
}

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
