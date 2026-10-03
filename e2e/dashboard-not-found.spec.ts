import { test, expect, type Page } from "@playwright/test";
import { TENANTS, login } from "./fixtures";
import { createPgClient } from "../src/db/connection";

/**
 * Dashboard [id] pages: a malformed id or a well-formed id that matches
 * nothing (or belongs to another tenant) shows the Next not-found page with
 * a 404, never a server error.
 */
const U = TENANTS.cstore; // distributor skin: has brands, customers, store pricing
const UNKNOWN = "6fc75536-7e6c-4a18-bdd4-1c2169a96b14";
const JUNK = ["junk", "1", `${UNKNOWN}x`];

const PAGES: ((id: string) => string)[] = [
  (id) => `/dashboard/projects/${id}`,
  (id) => `/dashboard/projects/${id}/edit`,
  (id) => `/dashboard/projects/${id}/preview`,
  (id) => `/dashboard/brands/${id}`,
  (id) => `/dashboard/brands/${id}/edit`,
  (id) => `/dashboard/brands/${id}/packages/new`,
  (id) => `/dashboard/brands/${id}/packages/${UNKNOWN}/edit`,
  (id) => `/dashboard/items/${id}/edit`,
  (id) => `/dashboard/customers/${id}`,
  (id) => `/dashboard/customers/${id}/edit`,
  (id) => `/dashboard/customers/${id}/pricing`,
];

async function expectNotFound(page: Page, path: string) {
  const res = await page.goto(path);
  expect(res?.status(), path).toBe(404);
  await expect(page.getByText(/could not be found/i), path).toBeVisible();
}

test.describe("Dashboard [id] pages: not-found, not a server error", () => {
  test.beforeEach(async ({ page }) => {
    await login(page, U.email, U.password);
  });

  test("a malformed id shows the not-found page on every [id] page", async ({ page }) => {
    for (const p of PAGES) for (const junk of JUNK) await expectNotFound(page, p(encodeURIComponent(junk)));
  });

  test("a well-formed id that matches nothing shows the not-found page", async ({ page }) => {
    for (const p of PAGES) await expectNotFound(page, p(UNKNOWN));
  });

  test.describe("with real ids (needs DATABASE_URL)", () => {
    test.skip(!process.env.DATABASE_URL, "needs DATABASE_URL to read seeded ids");

    test("a malformed package id under a real brand, and another tenant's project", async ({ page }) => {
      const sql = createPgClient(process.env.DATABASE_URL!, { max: 1 });
      try {
        const [me] = await sql`select account_id from users where email = ${U.email}`;
        const [brand] = await sql`select id from brands where account_id = ${me.account_id} limit 1`;
        const [mine] = await sql`select id from projects where account_id = ${me.account_id} limit 1`;
        const [theirs] = await sql`select id from projects where account_id <> ${me.account_id} limit 1`;

        await expectNotFound(page, `/dashboard/brands/${brand.id}/packages/junk/edit`);
        await expectNotFound(page, `/dashboard/projects/${theirs.id}`);

        // Sanity: a real page of the caller's own still renders.
        const ok = await page.goto(`/dashboard/projects/${mine.id}`);
        expect(ok?.status()).toBe(200);
        await expect(page.getByText(/could not be found/i)).toHaveCount(0);
      } finally {
        await sql.end();
      }
    });
  });
});
