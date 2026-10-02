import { test, expect } from "@playwright/test";
import { TENANTS, login } from "./fixtures";
import { createPgClient } from "../src/db/connection";

/**
 * POST/GET/DELETE /api/retails (per-store / door prices) against the real DB:
 * single upsert, bulk replace, delete, and the retailer-skin refusal. The
 * cstore tenant's store prices are restored afterwards.
 */
const D = TENANTS.cstore; // distributor
const R = TENANTS.shopify; // retailer

type Sql = ReturnType<typeof createPgClient>;

test.describe.serial("Store prices API (real DB)", () => {
  test.skip(!process.env.DATABASE_URL, "needs DATABASE_URL to read ids and restore prices");

  let sql: Sql;
  let acc = "";
  let customer = "";
  let itemIds: string[] = [];
  let original: Record<string, unknown>[] = [];

  test.beforeAll(async () => {
    sql = createPgClient(process.env.DATABASE_URL!, { max: 1 });
    const [u] = await sql`select account_id from users where email = ${D.email}`;
    acc = u.account_id;
    const [c] = await sql`select id from customers where account_id = ${acc} order by id limit 1`;
    customer = c.id;
    itemIds = (await sql`select id from items where account_id = ${acc} order by id limit 3`).map((r) => r.id);
    original = await sql`select * from retails where account_id = ${acc}`;
  });

  test.afterAll(async () => {
    if (!sql) return;
    await sql`delete from retails where account_id = ${acc}`;
    for (const r of original) {
      await sql`insert into retails ${sql(r as Record<string, any>)}`;
    }
    await sql.end();
  });

  const pricesFor = async () =>
    Object.fromEntries(
      (await sql`select item_id, price from retails where customer_id = ${customer}`).map((r) => [r.item_id, r.price])
    );

  test("single upsert creates, then updates the same row; GET returns it", async ({ page }) => {
    await login(page, D.email, D.password);
    await sql`delete from retails where customer_id = ${customer}`;

    const first = await page.request.post("/api/retails", { data: { customerId: customer, itemId: itemIds[0], price: "2.25" } });
    expect(first.status()).toBe(200);
    const id = (await first.json()).retail.id;

    const second = await page.request.post("/api/retails", { data: { customerId: customer, itemId: itemIds[0], price: 2.5 } });
    expect(second.status()).toBe(200);
    expect((await second.json()).retail.id).toBe(id);
    expect(await pricesFor()).toEqual({ [itemIds[0]]: "2.50" });

    const list = await page.request.get(`/api/retails?customerId=${customer}`);
    const body = await list.json();
    expect(body.retails.map((r: any) => [r.itemId, r.price, r.item?.id])).toEqual([[itemIds[0], "2.50", itemIds[0]]]);
  });

  test("bulk replaces the store's whole price list and drops zero prices", async ({ page }) => {
    await login(page, D.email, D.password);
    const res = await page.request.post("/api/retails", {
      data: {
        customerId: customer,
        prices: [
          { itemId: itemIds[1], price: "3.00" },
          { itemId: itemIds[2], price: "0" },
        ],
      },
    });
    expect(res.status()).toBe(200);
    expect(await res.json()).toEqual({ success: true, created: 1 });
    expect(await pricesFor()).toEqual({ [itemIds[1]]: "3.00" });
  });

  test("a bad price in a bulk save is a 400 and the saved prices are unchanged", async ({ page }) => {
    await login(page, D.email, D.password);
    const before = await pricesFor();
    expect(Object.keys(before).length).toBeGreaterThan(0);
    const res = await page.request.post("/api/retails", {
      data: {
        customerId: customer,
        prices: [
          { itemId: itemIds[0], price: "4.00" },
          { itemId: itemIds[1], price: "abc" },
        ],
      },
    });
    expect(res.status()).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/Nothing was saved/);
    expect(body.invalidPrices.map((p: any) => p.itemId)).toEqual([itemIds[1]]);
    expect(await pricesFor()).toEqual(before);
  });

  test("an item listed twice in a bulk save is a 400 and the saved prices are unchanged", async ({ page }) => {
    await login(page, D.email, D.password);
    const before = await pricesFor();
    const res = await page.request.post("/api/retails", {
      data: {
        customerId: customer,
        prices: [
          { itemId: itemIds[0], price: "4.00" },
          { itemId: itemIds[0], price: "5.00" },
        ],
      },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).duplicateItemIds).toEqual([itemIds[0]]);
    expect(await pricesFor()).toEqual(before);
  });

  test("bulk save stores importer-normalized prices", async ({ page }) => {
    await login(page, D.email, D.password);
    const res = await page.request.post("/api/retails", {
      data: { customerId: customer, prices: [{ itemId: itemIds[1], price: "$3.00" }] },
    });
    expect(res.status()).toBe(200);
    expect(await pricesFor()).toEqual({ [itemIds[1]]: "3.00" });
  });

  test("DELETE removes one price; a second DELETE is 404", async ({ page }) => {
    await login(page, D.email, D.password);
    const [row] = await sql`select id from retails where customer_id = ${customer} limit 1`;
    expect((await page.request.delete(`/api/retails/${row.id}`)).status()).toBe(200);
    expect((await page.request.delete(`/api/retails/${row.id}`)).status()).toBe(404);
    expect(await pricesFor()).toEqual({});
  });

  test("GET without customerId is 400", async ({ page }) => {
    await login(page, D.email, D.password);
    expect((await page.request.get("/api/retails")).status()).toBe(400);
  });

  test("retailer tenants can't write store prices", async ({ page }) => {
    await login(page, R.email, R.password);
    const [u] = await sql`select account_id from users where email = ${R.email}`;
    const [c] = await sql`select id from customers where account_id = ${u.account_id} limit 1`;
    const [i] = await sql`select id from items where account_id = ${u.account_id} limit 1`;
    const before = await sql`select count(*)::int as n from retails where account_id = ${u.account_id}`;
    const res = await page.request.post("/api/retails", { data: { customerId: c.id, itemId: i.id, price: "1.00" } });
    expect(res.status()).toBe(403);
    const after = await sql`select count(*)::int as n from retails where account_id = ${u.account_id}`;
    expect(after[0].n).toBe(before[0].n);
  });
});
