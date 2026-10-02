import { test, expect, type APIRequestContext } from "@playwright/test";
import { TENANTS, login } from "./fixtures";
import { createPgClient } from "../src/db/connection";

/**
 * Tenant isolation across every id-taking API route, against the real server
 * and database. Signed in as tenant A (spirits), we aim each route at tenant
 * B's (beer) rows, and point A's own writes at B's brand / package / item /
 * store. Every attempt must be refused, and B's rows must be byte-for-byte
 * unchanged afterwards (DB snapshot). A's rows must be unchanged too, since
 * every refused cross-reference write should fail before writing.
 *
 * Needs DATABASE_URL (CI e2e has it) to read ids and snapshot both tenants.
 */
const A = TENANTS.spirits;
const B_EMAIL = TENANTS.beer.email;
const ISO_BRAND = "E2E Isolation Brand (delete me)";

type Sql = ReturnType<typeof createPgClient>;

interface Ids {
  accountId: string;
  brand: string;
  package: string;
  item: string;
  itemSku: string;
  itemPrice: string;
  customer: string;
  project: string;
  projectItem: string;
  retail: string;
  import: string;
}

async function idsFor(sql: Sql, email: string): Promise<Ids> {
  const [u] = await sql`select account_id from users where email = ${email}`;
  const acc = u.account_id as string;
  const one = async (q: Promise<any[]>) => (await q)[0];
  const brand = await one(sql`select id from brands where account_id = ${acc} order by id limit 1`);
  const pkg = await one(sql`select id from packages where account_id = ${acc} order by id limit 1`);
  const item = await one(sql`select id, sku, price from items where account_id = ${acc} order by id limit 1`);
  const customer = await one(sql`select id from customers where account_id = ${acc} order by id limit 1`);
  const project = await one(sql`
    select p.id from projects p where p.account_id = ${acc}
      and exists (select 1 from project_items pi where pi.project_id = p.id)
    order by p.id limit 1`);
  const pi = await one(sql`select id from project_items where project_id = ${project.id} order by id limit 1`);
  const retail = await one(sql`select id from retails where account_id = ${acc} order by id limit 1`);
  const imp = await one(sql`select id from imports where account_id = ${acc} order by created_at desc limit 1`);
  return {
    accountId: acc,
    brand: brand.id,
    package: pkg.id,
    item: item.id,
    itemSku: item.sku,
    itemPrice: item.price,
    customer: customer.id,
    project: project.id,
    projectItem: pi.id,
    retail: retail?.id,
    import: imp?.id,
  };
}

/** Every tenant-owned row, ordered, as one string. */
async function snapshot(sql: Sql, acc: string): Promise<string> {
  const parts = await Promise.all([
    sql`select * from accounts where id = ${acc}`,
    sql`select * from brands where account_id = ${acc} order by id`,
    sql`select * from packages where account_id = ${acc} order by id`,
    sql`select * from items where account_id = ${acc} order by id`,
    sql`select * from customers where account_id = ${acc} order by id`,
    sql`select * from projects where account_id = ${acc} order by id`,
    sql`select pi.* from project_items pi join projects p on p.id = pi.project_id where p.account_id = ${acc} order by pi.id`,
    sql`select * from retails where account_id = ${acc} order by id`,
    sql`select * from imports where account_id = ${acc} order by id`,
    sql`select c.* from import_price_changes c join imports i on i.id = c.import_id where i.account_id = ${acc} order by c.id`,
  ]);
  return JSON.stringify(parts);
}

const REFUSED = [403, 404];

async function expectRefused(
  request: APIRequestContext,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  data?: unknown
) {
  const res = await request.fetch(url, {
    method,
    headers: data === undefined ? undefined : { "Content-Type": "application/json" },
    data: data === undefined ? undefined : JSON.stringify(data),
  });
  expect(REFUSED, `${method} ${url} answered ${res.status()}`).toContain(res.status());
  return res;
}

test.describe.serial("API tenant isolation (real DB)", () => {
  test.skip(!process.env.DATABASE_URL, "needs DATABASE_URL to read ids and snapshot tenants");

  let sql: Sql;
  let a: Ids;
  let b: Ids;
  let seededImportId: string | null = null;
  let bBefore = "";
  let aBefore = "";

  test.beforeAll(async () => {
    sql = createPgClient(process.env.DATABASE_URL!, { max: 1 });
    // Tenant B gets one import run (with a change row) so the imports routes have a target.
    const [bu] = await sql`select account_id from users where email = ${B_EMAIL}`;
    const [bi] = await sql`select id, price from items where account_id = ${bu.account_id} order by id limit 1`;
    const [run] = await sql`
      insert into imports (account_id, format, file_name, items_updated, prices_changed)
      values (${bu.account_id}, 'platen', 'e2e-isolation.csv', 1, 1) returning id`;
    seededImportId = run.id;
    await sql`insert into import_price_changes (import_id, item_id, old_price, new_price)
              values (${run.id}, ${bi.id}, '1.00', ${bi.price})`;

    a = await idsFor(sql, A.email);
    b = await idsFor(sql, B_EMAIL);
    // For the import test: one of B's SKUs that A doesn't have, so cleanup can't touch A's own items.
    const [free] = await sql`
      select id, sku, price from items where account_id = ${b.accountId}
        and lower(sku) not in (select lower(sku) from items where account_id = ${a.accountId})
      order by id limit 1`;
    b.item = free.id;
    b.itemSku = free.sku;
    b.itemPrice = free.price;
    bBefore = await snapshot(sql, b.accountId);
    aBefore = await snapshot(sql, a.accountId);
  });

  test.afterAll(async () => {
    if (!sql) return;
    if (seededImportId) await sql`delete from imports where id = ${seededImportId}`;
    if (a) {
      // Rows the import test adds to A (its own brand/package/item and the run).
      await sql`delete from items where account_id = ${a.accountId} and sku = ${b.itemSku}`;
      await sql`delete from packages where account_id = ${a.accountId}
                and brand_id in (select id from brands where account_id = ${a.accountId} and name = ${ISO_BRAND})`;
      await sql`delete from brands where account_id = ${a.accountId} and name = ${ISO_BRAND}`;
      await sql`delete from imports where account_id = ${a.accountId} and file_name = 'e2e-isolation-import.csv'`;
    }
    await sql.end();
  });

  test("tenant A cannot read, change or delete tenant B's rows by id", async ({ page }) => {
    await login(page, A.email, A.password);
    const r = page.request;

    for (const kind of ["brands", "packages", "customers"]) {
      const id = kind === "brands" ? b.brand : kind === "packages" ? b.package : b.customer;
      await expectRefused(r, "GET", `/api/${kind}/${id}`);
      await expectRefused(r, "PATCH", `/api/${kind}/${id}`, { name: "pwned" });
      await expectRefused(r, "DELETE", `/api/${kind}/${id}`);
    }

    await expectRefused(r, "PATCH", `/api/items/${b.item}`, { name: "pwned", price: "0.01" });
    await expectRefused(r, "DELETE", `/api/items/${b.item}`);

    await expectRefused(r, "PATCH", `/api/projects/${b.project}`, { name: "pwned" });
    await expectRefused(r, "DELETE", `/api/projects/${b.project}`);
    await expectRefused(r, "POST", `/api/projects/${b.project}/items`, { itemIds: [a.item] });
    await expectRefused(r, "PATCH", `/api/projects/${b.project}/items/${b.projectItem}`, { quantity: 7 });
    await expectRefused(r, "DELETE", `/api/projects/${b.project}/items/${b.projectItem}`);
    // A's own project id with B's project-item id: still refused.
    await expectRefused(r, "PATCH", `/api/projects/${a.project}/items/${b.projectItem}`, { quantity: 7 });
    await expectRefused(r, "DELETE", `/api/projects/${a.project}/items/${b.projectItem}`);
    await expectRefused(r, "GET", `/api/projects/${b.project}/pdf`);

    await expectRefused(r, "DELETE", `/api/retails/${b.retail}`);

    await expectRefused(r, "GET", `/api/imports/${b.import}`);
    await expectRefused(r, "POST", `/api/imports/${b.import}/print-project`, { itemIds: [b.item] });
  });

  test("tenant A cannot point its own rows at tenant B's brand, package, item or store", async ({ page }) => {
    await login(page, A.email, A.password);
    const r = page.request;

    await expectRefused(r, "POST", "/api/packages", { brandId: b.brand, name: "x", size: "1", unit: "ct" });
    await expectRefused(r, "PATCH", `/api/packages/${a.package}`, { brandId: b.brand });
    await expectRefused(r, "POST", "/api/items", { name: "x", sku: "E2E-ISO-NEW", price: "1.00", packageId: b.package });
    await expectRefused(r, "PATCH", `/api/items/${a.item}`, { packageId: b.package });
    await expectRefused(r, "POST", "/api/projects", { name: "x", customerId: b.customer });
    await expectRefused(r, "PATCH", `/api/projects/${a.project}`, { customerId: b.customer });
    await expectRefused(r, "POST", `/api/projects/${a.project}/items`, { itemIds: [b.item] });
    await expectRefused(r, "POST", "/api/retails", { customerId: b.customer, itemId: a.item, price: "1.00" });
    await expectRefused(r, "POST", "/api/retails", { customerId: a.customer, itemId: b.item, price: "1.00" });
    await expectRefused(r, "POST", "/api/retails", { customerId: b.customer, prices: [{ itemId: a.item, price: "1.00" }] });
    await expectRefused(r, "POST", "/api/retails", { customerId: a.customer, prices: [{ itemId: b.item, price: "1.00" }] });
  });

  test("list endpoints only return the caller's rows", async ({ page }) => {
    await login(page, A.email, A.password);
    const r = page.request;
    const bIds = [b.brand, b.package, b.item, b.customer, b.project, b.retail];
    for (const url of ["/api/brands", "/api/packages", "/api/items", "/api/customers", "/api/projects"]) {
      const res = await r.get(url);
      expect(res.status(), url).toBe(200);
      const text = await res.text();
      for (const id of bIds) expect(text, `${url} leaked ${id}`).not.toContain(id);
    }
    // B's store prices are invisible even when asked for by B's customer id.
    const retails = await r.get(`/api/retails?customerId=${b.customer}`);
    expect(retails.status()).toBe(200);
    expect((await retails.json()).retails).toEqual([]);
  });

  test("no refused request changed either tenant", async () => {
    expect(await snapshot(sql, b.accountId)).toBe(bBefore);
    expect(await snapshot(sql, a.accountId)).toBe(aBefore);
  });

  test("importing tenant B's SKU into tenant A creates A's own item and never touches B", async ({ page }) => {
    await login(page, A.email, A.password);
    const csv =
      "manufacturer_name,brand_name,brand_description,package_name,package_size,package_unit,package_description,item_name,item_sku,item_price,item_upc,item_description\n" +
      `,${ISO_BRAND},,Single,1,ct,,Isolation Item,${b.itemSku},0.01,,\n`;
    const res = await page.request.post("/api/import", {
      multipart: {
        action: "import",
        file: { name: "e2e-isolation-import.csv", mimeType: "text/csv", buffer: Buffer.from(csv) },
      },
    });
    expect(res.status()).toBe(200);

    const [mine] = await sql`select price from items where account_id = ${a.accountId} and sku = ${b.itemSku}`;
    expect(mine.price).toBe("0.01");
    const [theirs] = await sql`select price from items where id = ${b.item}`;
    expect(theirs.price).toBe(b.itemPrice);
    expect(await snapshot(sql, b.accountId)).toBe(bBefore);
  });
});
