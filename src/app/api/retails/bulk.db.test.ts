/**
 * Bulk store-price save against a real Postgres: if the insert fails after the
 * delete, the store keeps its old prices (the two run in one transaction).
 *
 * Needs DATABASE_URL pointing at a migrated Platen database; skipped without
 * one (CI's unit job has no Postgres). The account it creates is deleted
 * (cascade) afterwards.
 */
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { randomUUID } from "crypto";

const state = vi.hoisted(() => ({ accountId: "", failRetailInsert: false }));

vi.mock("@/lib/auth", () => ({
  auth: async () => ({ user: { id: "user-db-test", accountId: state.accountId } }),
}));

// Wrap the real db so the retails insert inside the transaction can be made
// to fail with a real Postgres error, after the real delete has run.
vi.mock("@/db", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db")>();
  const { sql } = await import("drizzle-orm");
  const schema = await import("@/db/schema");
  const realDb = actual.db;
  const wrapped = new Proxy(realDb, {
    get(target, prop, receiver) {
      if (prop !== "transaction") return Reflect.get(target, prop, receiver);
      return (fn: (tx: unknown) => Promise<unknown>, config?: unknown) =>
        target.transaction(async (tx) => {
          const txProxy = new Proxy(tx, {
            get(t, p, r) {
              if (p !== "insert") return Reflect.get(t, p, r);
              return (table: unknown) => {
                if (table === schema.retails && state.failRetailInsert) {
                  return { values: () => t.execute(sql`SELECT 'not-a-price'::numeric`) };
                }
                return t.insert(table as typeof schema.retails);
              };
            },
          });
          return fn(txProxy);
        }, config as never);
    },
  });
  return { db: wrapped };
});

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("bulk store prices against Postgres", () => {
  let db: typeof import("@/db").db;
  let schema: typeof import("@/db/schema");
  let POST: typeof import("./route").POST;
  let eq: typeof import("drizzle-orm").eq;
  let store = "";
  let itemA = "";
  let itemB = "";

  beforeAll(async () => {
    ({ db } = await import("@/db"));
    schema = await import("@/db/schema");
    ({ POST } = await import("./route"));
    ({ eq } = await import("drizzle-orm"));
    state.accountId = randomUUID();
    await db.insert(schema.accounts).values({ id: state.accountId, name: "vitest bulk retails" });
    const [c] = await db.insert(schema.customers).values({ accountId: state.accountId, name: "Store 1" }).returning();
    store = c.id;
    const [a, b] = await db
      .insert(schema.items)
      .values([
        { accountId: state.accountId, name: "A", sku: "VB-A", price: "1.00" },
        { accountId: state.accountId, name: "B", sku: "VB-B", price: "2.00" },
      ])
      .returning();
    itemA = a.id;
    itemB = b.id;
  });

  afterAll(async () => {
    if (db) await db.delete(schema.accounts).where(eq(schema.accounts.name, "vitest bulk retails"));
  });

  const bulk = (prices: { itemId: string; price: string }[]) =>
    POST(
      new NextRequest("http://localhost/api/retails", {
        method: "POST",
        body: JSON.stringify({ customerId: store, prices }),
      })
    );
  const prices = async () =>
    Object.fromEntries(
      (await db.select().from(schema.retails).where(eq(schema.retails.customerId, store))).map((r) => [r.itemId, r.price])
    );

  it("saves, then a failed insert leaves the saved prices in place", async () => {
    state.failRetailInsert = false;
    expect((await bulk([{ itemId: itemA, price: "3.00" }, { itemId: itemB, price: "4.00" }])).status).toBe(200);
    expect(await prices()).toEqual({ [itemA]: "3.00", [itemB]: "4.00" });

    state.failRetailInsert = true;
    const res = await bulk([{ itemId: itemA, price: "9.00" }]);
    expect(res.status).toBe(500);
    expect(await prices()).toEqual({ [itemA]: "3.00", [itemB]: "4.00" });
  });

  it("a bad price is a 400 and the saved prices stay", async () => {
    state.failRetailInsert = false;
    const res = await bulk([{ itemId: itemA, price: "5.00" }, { itemId: itemB, price: "abc" }]);
    expect(res.status).toBe(400);
    expect(await prices()).toEqual({ [itemA]: "3.00", [itemB]: "4.00" });
  });
});
