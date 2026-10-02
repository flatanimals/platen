/**
 * The downloadable CSV template must import cleanly through the real Platen
 * importer, including the optional item_upc column. The database is faked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

vi.mock("@/lib/auth", () => ({
  auth: async () => ({ user: { id: "user-a", accountId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa" } }),
}));

const { written } = vi.hoisted(() => ({ written: [] as { table: unknown; values: Record<string, unknown> }[] }));

vi.mock("@/db", () => {
  let nextId = 1;
  const tx = {
    query: {
      brands: { findMany: async () => [] },
      packages: { findMany: async () => [] },
      items: { findMany: async () => [] },
    },
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown> | Record<string, unknown>[]) => {
        for (const v of Array.isArray(values) ? values : [values]) written.push({ table, values: v });
        const row = { id: `id-${nextId++}`, ...(Array.isArray(values) ? values[0] : values) };
        return { returning: async () => [row], then: (ok: (v: unknown) => void) => ok(undefined) };
      },
    }),
    update: () => ({ set: () => ({ where: async () => undefined }) }),
    execute: async () => [], // #55 history retention prune
  };
  return { db: { transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) } };
});

import { POST } from "@/app/api/import/route";
import { items as itemsTable } from "@/db/schema";
import { CSV_TEMPLATE, CSV_TEMPLATE_FILENAME } from "./csv-template";

async function call(action: "preview" | "import") {
  const form = new FormData();
  form.append("file", new File([CSV_TEMPLATE], CSV_TEMPLATE_FILENAME, { type: "text/csv" }));
  form.append("action", action);
  const res = await POST(new NextRequest("http://localhost/api/import", { method: "POST", body: form }));
  return { status: res.status, body: await res.json() };
}

beforeEach(() => {
  written.length = 0;
});

describe("CSV template download", () => {
  it("has an item_upc column", () => {
    const header = CSV_TEMPLATE.split("\n")[0].split(",");
    expect(header).toContain("item_upc");
    expect(header.indexOf("item_upc")).toBe(header.indexOf("item_price") + 1);
  });

  it("previews as importable with no errors", async () => {
    const res = await call("preview");
    expect(res.status).toBe(200);
    expect(res.body.canImport).toBe(true);
  });

  it("imports every row and stores the UPCs (blank UPC -> null)", async () => {
    const res = await call("import");
    expect(res.status).toBe(200);
    const saved = written.filter((w) => w.table === itemsTable).map((w) => [w.values.sku, w.values.upc]);
    expect(saved).toEqual([
      ["PROD-001", "400000000015"],
      ["PROD-002", "400000000022"],
      ["PROD-003", "400000000039"],
      ["PROD-004", null],
      ["PROD-005", "400000000053"],
      ["PROD-006", null],
    ]);
  });
});
