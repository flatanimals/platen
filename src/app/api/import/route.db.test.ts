/**
 * #48 against a real Postgres: every import write runs in one transaction, so
 * a row that fails mid-import rolls back the rows written before it.
 *
 * Needs DATABASE_URL pointing at a migrated Platen database, for example
 *   export $(grep DATABASE_URL .env.local | xargs) && npx vitest run src/app/api/import
 * It is skipped when DATABASE_URL is unset (CI has no Postgres). Each test
 * uses a throwaway account that is deleted (cascade) afterwards.
 */
import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { randomUUID } from "crypto";

const state = vi.hoisted(() => ({ accountId: "", failOnItemInsert: 0 }));

vi.mock("@/lib/auth", () => ({
  auth: async () => ({ user: { id: "user-db-test", accountId: state.accountId } }),
}));

// Wrap the real db so a test can make the Nth item insert fail with a real
// Postgres error (22P02) inside the import transaction.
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
          let itemInserts = 0;
          const txProxy = new Proxy(tx, {
            get(t, p, r) {
              if (p !== "insert") return Reflect.get(t, p, r);
              return (table: unknown) => {
                if (table === schema.items && ++itemInserts === state.failOnItemInsert) {
                  const fail = () => t.execute(sql`SELECT 'not-a-price'::numeric`);
                  return { values: () => ({ returning: fail }) };
                }
                return t.insert(table as typeof schema.items);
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

describe.skipIf(!hasDb)("import route against Postgres (#48)", () => {
  let db: typeof import("@/db").db;
  let schema: typeof import("@/db/schema");
  let POST: typeof import("./route").POST;
  let eq: typeof import("drizzle-orm").eq;

  beforeAll(async () => {
    ({ db } = await import("@/db"));
    schema = await import("@/db/schema");
    ({ POST } = await import("./route"));
    ({ eq } = await import("drizzle-orm"));
  });

  beforeEach(async () => {
    state.failOnItemInsert = 0;
    state.accountId = randomUUID();
    await db.insert(schema.accounts).values({ id: state.accountId, name: "vitest #48 rollback" });
  });

  afterAll(async () => {
    await db.delete(schema.accounts).where(eq(schema.accounts.name, "vitest #48 rollback"));
  });

  async function importCsv(csv: string) {
    const form = new FormData();
    form.append("file", new File([csv], "rollback.csv", { type: "text/csv" }));
    form.append("action", "import");
    const res = await POST(new NextRequest("http://localhost/api/import", { method: "POST", body: form }));
    return { status: res.status, body: await res.json() };
  }

  async function counts() {
    const [b, p, i] = await Promise.all([
      db.select().from(schema.brands).where(eq(schema.brands.accountId, state.accountId)),
      db.select().from(schema.packages).where(eq(schema.packages.accountId, state.accountId)),
      db.select().from(schema.items).where(eq(schema.items.accountId, state.accountId)),
    ]);
    return { brands: b.length, packages: p.length, items: i.length };
  }

  const csv = `URL handle,Title,Vendor,Status,Option1 name,Option1 value,SKU,Barcodes,Price
qa-good-first,QA Good First,QA Goods,active,Title,Default Title,QA-GF-1,,7.00
qa-bad-second,QA Bad Second,QA Goods,active,Title,Default Title,QA-BS-2,,$8.00
qa-good-third,QA Good Third,QA Goods,active,Title,Default Title,QA-GT-3,,9.00`;

  it("imports the issue's file, including '$8.00', in full", async () => {
    const res = await importCsv(csv);
    expect(res.status).toBe(200);
    const saved = await db.select().from(schema.items).where(eq(schema.items.accountId, state.accountId));
    expect(saved.map((i) => [i.sku, i.price]).sort()).toEqual([
      ["QA-BS-2", "8.00"],
      ["QA-GF-1", "7.00"],
      ["QA-GT-3", "9.00"],
    ]);
  });

  it("rolls back every write when row 3 fails mid-import and returns 422 with that row", async () => {
    state.failOnItemInsert = 2; // second item = CSV row 3
    const res = await importCsv(csv);
    expect(res.status).toBe(422);
    expect(res.body.failedRows).toEqual([3]);
    // Row 2's brand, package and item were written before the failure; all gone.
    expect(await counts()).toEqual({ brands: 0, packages: 0, items: 0 });
  });

  it("rejects a non-numeric price with 422 before writing anything", async () => {
    const res = await importCsv(csv.replace("$8.00", "abc"));
    expect(res.status).toBe(422);
    expect(res.body.failedRows).toEqual([3]);
    expect(await counts()).toEqual({ brands: 0, packages: 0, items: 0 });
  });
  it("records new items with the import so Print changed can offer them (#55)", async () => {
    const first = await importCsv(csv);
    expect(first.status).toBe(200);
    expect(first.body.result.importId).toBeTruthy();
    const rows = await db
      .select()
      .from(schema.importPriceChanges)
      .where(eq(schema.importPriceChanges.importId, first.body.result.importId));
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.isNew && r.oldPrice === null)).toBe(true);
    expect(rows.map((r) => r.newPrice).sort()).toEqual(["7.00", "8.00", "9.00"]);

    const second = await importCsv(
      csv.replace("QA-GF-1,,7.00", "QA-GF-1,,7.50") +
        "\nqa-new-fourth,QA New Fourth,QA Goods,active,Title,Default Title,QA-NF-4,,4.00"
    );
    expect(second.status).toBe(200);
    const rows2 = await db
      .select()
      .from(schema.importPriceChanges)
      .where(eq(schema.importPriceChanges.importId, second.body.result.importId));
    const changed = rows2.filter((r) => !r.isNew);
    const fresh = rows2.filter((r) => r.isNew);
    expect(changed.map((r) => [r.oldPrice, r.newPrice])).toEqual([["7.00", "7.50"]]);
    expect(fresh.map((r) => r.newPrice)).toEqual(["4.00"]);
  });

  it("records a run with nothing to review, but returns no importId (#55 history)", async () => {
    await importCsv(csv);
    const again = await importCsv(csv);
    expect(again.status).toBe(200);
    expect(again.body.result.importId).toBeUndefined();
    const runs = await db.select().from(schema.imports).where(eq(schema.imports.accountId, state.accountId));
    expect(runs).toHaveLength(2);
  });

  it("keeps the newest 10 runs per tenant; the 11th prunes the oldest and its change rows; other tenants untouched", async () => {
    const { and, inArray, asc } = await import("drizzle-orm");
    const other = randomUUID();
    await db.insert(schema.accounts).values({ id: other, name: "vitest #48 rollback" });
    const otherRuns = Array.from({ length: 12 }, (_, i) => ({
      accountId: other,
      format: "platen",
      fileName: `other-${i}.csv`,
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
    }));
    await db.insert(schema.imports).values(otherRuns);

    const first = await importCsv(csv); // run 1: 3 new items, has change rows
    const firstId = first.body.result.importId as string;
    expect(firstId).toBeTruthy();
    for (let i = 0; i < 9; i++) {
      await importCsv(csv.replace("QA-GF-1,,7.00", `QA-GF-1,,7.${String(i + 10)}`));
    }
    let mine = await db.select().from(schema.imports).where(eq(schema.imports.accountId, state.accountId));
    expect(mine).toHaveLength(10);
    expect(mine.some((r) => r.id === firstId)).toBe(true);

    await importCsv(csv.replace("QA-GF-1,,7.00", "QA-GF-1,,6.00")); // run 11
    mine = await db
      .select()
      .from(schema.imports)
      .where(eq(schema.imports.accountId, state.accountId))
      .orderBy(asc(schema.imports.createdAt));
    expect(mine).toHaveLength(10);
    expect(mine.some((r) => r.id === firstId)).toBe(false);
    const orphanRows = await db
      .select()
      .from(schema.importPriceChanges)
      .where(eq(schema.importPriceChanges.importId, firstId));
    expect(orphanRows).toHaveLength(0);

    // Items themselves are never touched by pruning.
    expect((await counts()).items).toBe(3);

    const theirs = await db
      .select()
      .from(schema.imports)
      .where(and(eq(schema.imports.accountId, other), inArray(schema.imports.fileName, otherRuns.map((r) => r.fileName))));
    expect(theirs).toHaveLength(12);
  });
});
