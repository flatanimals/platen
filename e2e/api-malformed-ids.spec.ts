import { test, expect } from "@playwright/test";
import { TENANTS, login } from "./fixtures";

/**
 * A malformed id (not a uuid) on any id-taking API route is a plain 404,
 * never a 500 from Postgres. Signed in, so the id check is what answers.
 */
const U = TENANTS.cstore;
const OK = "6fc75536-7e6c-4a18-bdd4-1c2169a96b14"; // well-formed, matches nothing
const JUNK = ["junk", "1", "' or 1=1 --", `${OK}x`];

type Method = "GET" | "POST" | "PATCH" | "DELETE";
const ROUTES: [Method, (id: string) => string, unknown?][] = [
  ["GET", (id) => `/api/brands/${id}`],
  ["PATCH", (id) => `/api/brands/${id}`, { name: "x" }],
  ["DELETE", (id) => `/api/brands/${id}`],
  ["GET", (id) => `/api/packages/${id}`],
  ["PATCH", (id) => `/api/packages/${id}`, { name: "x" }],
  ["DELETE", (id) => `/api/packages/${id}`],
  ["GET", (id) => `/api/customers/${id}`],
  ["PATCH", (id) => `/api/customers/${id}`, { name: "x" }],
  ["DELETE", (id) => `/api/customers/${id}`],
  ["PATCH", (id) => `/api/items/${id}`, { name: "x" }],
  ["DELETE", (id) => `/api/items/${id}`],
  ["PATCH", (id) => `/api/projects/${id}`, { name: "x" }],
  ["DELETE", (id) => `/api/projects/${id}`],
  ["POST", (id) => `/api/projects/${id}/items`, { itemIds: [OK] }],
  ["PATCH", (id) => `/api/projects/${id}/items/${OK}`, { quantity: 1 }],
  ["DELETE", (id) => `/api/projects/${id}/items/${OK}`],
  ["PATCH", (id) => `/api/projects/${OK}/items/${id}`, { quantity: 1 }],
  ["DELETE", (id) => `/api/projects/${OK}/items/${id}`],
  ["GET", (id) => `/api/projects/${id}/pdf`],
  ["DELETE", (id) => `/api/retails/${id}`],
  ["GET", (id) => `/api/imports/${id}`],
  ["POST", (id) => `/api/imports/${id}/print-project`, { itemIds: [OK] }],
  ["GET", (id) => `/api/packages?brandId=${encodeURIComponent(id)}`],
  ["GET", (id) => `/api/retails?customerId=${encodeURIComponent(id)}`],
];

test("every id route answers 404 for a malformed id", async ({ page }) => {
  await login(page, U.email, U.password);
  const failures: string[] = [];
  for (const [method, url, data] of ROUTES) {
    for (const junk of JUNK) {
      const path = url(encodeURIComponent(junk)).replace(/%2F/g, "/");
      const res = await page.request.fetch(path, {
        method,
        headers: data === undefined ? undefined : { "Content-Type": "application/json" },
        data: data === undefined ? undefined : JSON.stringify(data),
      });
      if (res.status() !== 404) failures.push(`${method} ${path} -> ${res.status()}`);
    }
  }
  expect(failures).toEqual([]);
});

test("a well-formed id that matches nothing is still a 404", async ({ page }) => {
  await login(page, U.email, U.password);
  for (const path of [`/api/brands/${OK}`, `/api/customers/${OK}`, `/api/projects/${OK}/pdf`, `/api/imports/${OK}`]) {
    expect((await page.request.get(path)).status(), path).toBe(404);
  }
});
