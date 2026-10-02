/**
 * #48: preview and import use the same price parser and the same validation,
 * so a row the preview rejects is a row the import rejects (422, nothing
 * written), and a file the preview accepts is written with the prices the
 * preview showed. The database is faked here; the real-Postgres rollback test
 * lives in route.db.test.ts.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";

const ACCOUNT = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";

vi.mock("@/lib/auth", () => ({
  auth: async () => ({ user: { id: "user-a", accountId: ACCOUNT } }),
}));

const { written, transaction, existing, updates } = vi.hoisted(() => ({
  written: [] as { table: unknown; values: Record<string, unknown> }[],
  transaction: vi.fn(),
  existing: { brands: [] as Record<string, unknown>[], packages: [] as Record<string, unknown>[] },
  updates: [] as { table: unknown; values: Record<string, unknown> }[],
}));

vi.mock("@/db", () => {
  let nextId = 1;
  const tx = {
    query: {
      brands: { findMany: async () => existing.brands },
      packages: { findMany: async () => existing.packages },
      items: { findMany: async () => [] },
    },
    insert: (table: unknown) => ({
      values: (values: Record<string, unknown> | Record<string, unknown>[]) => {
        for (const v of Array.isArray(values) ? values : [values]) written.push({ table, values: v });
        const row = { id: `id-${nextId++}`, ...(Array.isArray(values) ? values[0] : values) };
        return { returning: async () => [row], then: (ok: (v: unknown) => void) => ok(undefined) };
      },
    }),
    update: (table: unknown) => ({
      set: (values: Record<string, unknown>) => {
        updates.push({ table, values });
        return { where: async () => undefined };
      },
    }),
    // Retention prune (#55 history). The real DELETE is covered in route.db.test.ts.
    execute: async () => [],
  };
  transaction.mockImplementation(async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx));
  return { db: { transaction } };
});

import { POST } from "./route";
import { items as itemsTable, packages as packagesTable, brands as brandsTable } from "@/db/schema";

function request(csv: string, action: "preview" | "import") {
  const form = new FormData();
  form.append("file", new File([csv], "test.csv", { type: "text/csv" }));
  form.append("action", action);
  return new NextRequest("http://localhost/api/import", { method: "POST", body: form });
}

async function call(csv: string, action: "preview" | "import") {
  const res = await POST(request(csv, action));
  return { status: res.status, body: await res.json() };
}

function writtenItemPrices() {
  return written.filter((w) => w.table === itemsTable).map((w) => [w.values.sku, w.values.price]);
}

const SHOPIFY_HEADER = "URL handle,Title,Vendor,Status,Option1 name,Option1 value,SKU,Barcodes,Price";
const PLATEN_HEADER = "brand_name,package_name,item_name,item_sku,item_price";

beforeEach(() => {
  written.length = 0;
  updates.length = 0;
  existing.brands = [];
  existing.packages = [];
  transaction.mockClear();
});

describe("Shopify import: preview and import agree on prices (#48)", () => {
  const good = `${SHOPIFY_HEADER}
qa-good-first,QA Good First,QA Goods,active,Title,Default Title,QA-GF-1,,7.00
qa-bad-second,QA Bad Second,QA Goods,active,Title,Default Title,QA-BS-2,,$8.00
qa-good-third,QA Good Third,QA Goods,active,Title,Default Title,QA-GT-3,,"1,234.5"
qa-blank,QA Blank,QA Goods,active,Title,Default Title,QA-BL-4,,`;

  it("accepts '$8.00' and '1,234.5' in preview and writes the same normalized prices on import", async () => {
    const preview = await call(good, "preview");
    expect(preview.status).toBe(200);
    expect(preview.body.canImport).toBe(true);
    expect(preview.body.errors).toEqual([]);
    const previewPrices = preview.body.preview.map((r: { itemSku: string; itemPrice: string }) => [r.itemSku, r.itemPrice]);
    expect(previewPrices).toEqual([
      ["QA-GF-1", "7.00"],
      ["QA-BS-2", "8.00"],
      ["QA-GT-3", "1234.50"],
    ]);
    // Blank price: skipped and counted, never $0.00.
    expect(preview.body.summary.skippedByReason.no_price).toBe(1);

    const imported = await call(good, "import");
    expect(imported.status).toBe(200);
    expect(transaction).toHaveBeenCalledTimes(1);
    expect(writtenItemPrices()).toEqual(previewPrices);
  });

  it("flags 'abc' and '-5' in preview and the import rejects the same rows with 422, writing nothing", async () => {
    const bad = `${SHOPIFY_HEADER}
qa-good-first,QA Good First,QA Goods,active,Title,Default Title,QA-GF-1,,7.00
qa-bad-second,QA Bad Second,QA Goods,active,Title,Default Title,QA-BS-2,,abc
qa-bad-third,QA Bad Third,QA Goods,active,Title,Default Title,QA-BT-3,,-5`;

    const preview = await call(bad, "preview");
    expect(preview.body.canImport).toBe(false);
    const previewErrorRows = preview.body.errors.map((e: { row: number }) => e.row);
    expect(previewErrorRows).toEqual([3, 4]);
    const statusByRow = Object.fromEntries(
      preview.body.preview.map((r: { rowNumber: number; status: string }) => [r.rowNumber, r.status])
    );
    expect(statusByRow).toMatchObject({ 3: "error", 4: "error" });

    const imported = await call(bad, "import");
    expect(imported.status).toBe(422);
    expect(imported.body.success).toBe(false);
    expect(imported.body.failedRows).toEqual(previewErrorRows);
    expect(imported.body.error).toContain("3, 4");
    expect(transaction).not.toHaveBeenCalled();
    expect(written).toEqual([]);
  });
});

describe("Platen CSV import: same parser, same agreement (#48)", () => {
  it("accepts '$8.00' and '1,234.50' and writes normalized prices", async () => {
    const csv = `${PLATEN_HEADER}
Acme,750ml,Good,P-1,$8.00
Acme,750ml,Grouped,P-2,"1,234.50"`;
    const preview = await call(csv, "preview");
    expect(preview.body.canImport).toBe(true);
    expect(preview.body.preview.map((r: { itemPrice: string }) => r.itemPrice)).toEqual(["8.00", "1234.50"]);

    const imported = await call(csv, "import");
    expect(imported.status).toBe(200);
    expect(writtenItemPrices()).toEqual([
      ["P-1", "8.00"],
      ["P-2", "1234.50"],
    ]);
  });

  it("rejects '8abc' (which parseFloat used to accept) in both preview and import", async () => {
    const csv = `${PLATEN_HEADER}
Acme,750ml,Good,P-1,7.00
Acme,750ml,Bad,P-2,8abc`;
    const preview = await call(csv, "preview");
    expect(preview.body.canImport).toBe(false);
    expect(preview.body.errors.map((e: { row: number }) => e.row)).toEqual([3]);

    const imported = await call(csv, "import");
    expect(imported.status).toBe(422);
    expect(imported.body.failedRows).toEqual([3]);
    expect(transaction).not.toHaveBeenCalled();
    expect(written).toEqual([]);
  });
});

describe("Shopify duplicate SKU in one file (#47)", () => {
  const csv = `${SHOPIFY_HEADER}
qa-dup-a,QA Dup A,QA Goods,active,Title,Default Title,QA-DUP,,10.00
qa-dup-b,QA Dup B,QA Goods,active,Title,Default Title,QA-DUP,,11.00`;

  it("flags row 3 in preview and imports only the first occurrence", async () => {
    const preview = await call(csv, "preview");
    expect(preview.body.canImport).toBe(true);
    expect(preview.body.summary.skippedByReason.duplicate_sku).toBe(1);
    const row3 = preview.body.preview.find((r: { rowNumber: number }) => r.rowNumber === 3);
    expect(row3.status).toBe("warning");
    expect(row3.warnings[0]).toContain("row 3 repeats row 2");

    const imported = await call(csv, "import");
    expect(imported.status).toBe(200);
    expect(imported.body.result.items).toMatchObject({ created: 1, updated: 0, pricesChanged: 0 });
    const itemWrites = written.filter((w) => w.table === itemsTable).map((w) => [w.values.sku, w.values.name, w.values.price]);
    expect(itemWrites).toEqual([["QA-DUP", "QA Dup A", "10.00"]]);
  });
});

describe("Platen CSV duplicate SKU in one file: first occurrence wins", () => {
  const csv = `${PLATEN_HEADER}
Acme,750ml,First,DUP-1,10.00
Acme,750ml,Other,OTHER-1,5.00
Acme,1L,Second,DUP-1,11.00
Acme,1L,Third,dup-1,12.00`;

  it("warns on the later rows with their row numbers in preview", async () => {
    const preview = await call(csv, "preview");
    expect(preview.status).toBe(200);
    expect(preview.body.canImport).toBe(true);
    expect(preview.body.summary.duplicateSkuRows).toEqual([4, 5]);
    const byRow = Object.fromEntries(
      preview.body.preview.map((r: { rowNumber: number; status: string; warnings: string[] }) => [r.rowNumber, r])
    );
    expect(byRow[2].status).toBe("ok");
    expect(byRow[4].status).toBe("warning");
    expect(byRow[4].warnings).toContain("Duplicate SKU: row 4 repeats row 2. Row 2 wins; this row is skipped.");
    expect(byRow[5].warnings).toContain("Duplicate SKU: row 5 repeats row 2. Row 2 wins; this row is skipped.");
  });

  it("writes only the first occurrence and never uses a duplicate as an update", async () => {
    const imported = await call(csv, "import");
    expect(imported.status).toBe(200);
    expect(imported.body.result.items).toMatchObject({ created: 2, updated: 0, pricesChanged: 0 });
    expect(imported.body.result.skippedDuplicateSkuRows).toEqual([4, 5]);
    const itemWrites = written
      .filter((w) => w.table === itemsTable)
      .map((w) => [w.values.sku, w.values.name, w.values.price]);
    expect(itemWrites).toEqual([
      ["DUP-1", "First", "10.00"],
      ["OTHER-1", "Other", "5.00"],
    ]);
    // The duplicate rows' package ("1L") is never created either.
    const packageNames = written.filter((w) => w.table === packagesTable).map((w) => w.values.name);
    expect(packageNames).toEqual(["750ml"]);
  });
});

describe("skipped breakdown in preview and import result (#53)", () => {
  const sum = (b: { buckets: { count: number; rows: number[] }[] }) => b.buckets.reduce((n, x) => n + x.rows.length, 0);

  it("Shopify: the breakdown lists each reason with row numbers and adds up in preview and result", async () => {
    const csv = `URL handle,Title,Vendor,Status,Option1 name,Option1 value,SKU,Barcodes,Price,Gift card
ok,OK,V,active,Title,Default Title,OK-1,,5.00,false
noprice,No Price,V,active,Title,Default Title,NP-1,,,false
dup,Dup,V,active,Title,Default Title,OK-1,,6.00,false
draft,Draft,V,draft,Title,Default Title,D-1,,5.00,false
gift,Gift,V,active,Title,Default Title,G-1,,25.00,true`;
    const preview = await call(csv, "preview");
    const pb = preview.body.summary.skippedBreakdown;
    expect(pb.buckets.map((b: { reason: string; rows: number[] }) => [b.reason, b.rows])).toEqual([
      ["no_price", [3]],
      ["duplicate_sku", [4]],
      ["draft", [5]],
      ["gift_card", [6]],
    ]);
    expect(pb.total).toBe(4);
    expect(sum(pb)).toBe(pb.total);

    const imported = await call(csv, "import");
    const rb = imported.body.result.summary.skippedBreakdown;
    expect(rb).toEqual(pb);
    expect(rb.total).toBe(imported.body.result.summary.skipped);
  });

  it("Shopify preview counts rejected-price rows as 'error' so the total still adds up", async () => {
    const csv = `URL handle,Title,Vendor,Status,Option1 name,Option1 value,SKU,Barcodes,Price
ok,OK,V,active,Title,Default Title,OK-1,,5.00
bad,Bad,V,active,Title,Default Title,B-1,,abc
noprice,No Price,V,active,Title,Default Title,NP-1,,`;
    const preview = await call(csv, "preview");
    const pb = preview.body.summary.skippedBreakdown;
    expect(pb.buckets.map((b: { reason: string; rows: number[] }) => [b.reason, b.rows])).toEqual([
      ["no_price", [4]],
      ["error", [3]],
    ]);
    expect(sum(pb)).toBe(pb.total);
  });

  it("Platen CSV: duplicate SKU, error and empty rows in preview; duplicates and empty rows in the result", async () => {
    const withError = `${PLATEN_HEADER}
Acme,750ml,First,DUP-1,10.00
Acme,750ml,Second,DUP-1,11.00
,,,,
Acme,750ml,Bad,BAD-1,abc`;
    const preview = await call(withError, "preview");
    const pb = preview.body.summary.skippedBreakdown;
    expect(pb.buckets.map((b: { reason: string; rows: number[] }) => [b.reason, b.rows])).toEqual([
      ["duplicate_sku", [3]],
      ["error", [5]],
      ["empty_row", [4]],
    ]);
    expect(sum(pb)).toBe(pb.total);

    const clean = withError.split("\n").slice(0, 4).join("\n");
    const imported = await call(clean, "import");
    expect(imported.status).toBe(200);
    const rb = imported.body.result.skippedBreakdown;
    expect(rb.buckets.map((b: { reason: string; rows: number[] }) => [b.reason, b.rows])).toEqual([
      ["duplicate_sku", [3]],
      ["empty_row", [4]],
    ]);
    expect(rb.total).toBe(2);
    expect(sum(rb)).toBe(rb.total);
  });
});

describe("Shopify file with two barcode columns is refused (#52)", () => {
  const csv = `URL handle,Title,Vendor,Status,SKU,Barcodes,Barcode,Price
qa-bc,QA Barcode,QA Goods,active,QA-BC-1,999999999993,012345678905,8.00`;
  const message = 'File has more than one barcode column ("Barcode", "Barcodes"). Keep one barcode column and upload again.';

  it("preview shows a blocking header error", async () => {
    const preview = await call(csv, "preview");
    expect(preview.status).toBe(200);
    expect(preview.body.canImport).toBe(false);
    expect(preview.body.summary.headerErrors).toEqual([message]);
    expect(preview.body.errors).toContainEqual({ row: 0, field: "header", message });
  });

  it("import returns 422 naming the columns and writes nothing", async () => {
    const imported = await call(csv, "import");
    expect(imported.status).toBe(422);
    expect(imported.body.success).toBe(false);
    expect(imported.body.error).toBe(`Import rejected: ${message} Nothing was imported.`);
    expect(imported.body.failedRows).toEqual([]);
    expect(transaction).not.toHaveBeenCalled();
    expect(written).toEqual([]);
  });

  it("a single barcode column still imports", async () => {
    const single = csv.replace(",Barcodes,Barcode,", ",Barcode,").replace(",999999999993,", ",");
    const imported = await call(single, "import");
    expect(imported.status).toBe(200);
    expect(written.filter((w) => w.table === itemsTable).map((w) => w.values.upc)).toEqual(["012345678905"]);
  });
});


describe("Shopify odd barcodes (#52 part 2)", () => {
  const header = "URL handle,Title,Vendor,Status,SKU,Barcodes,Price";
  const csv = `${header}
qa-apos,QA Apostrophe,QA Goods,active,QA-OB-1,'012345678905,8.00
qa-dash,QA Dash,QA Goods,active,QA-OB-2,036-000-291452,8.00
qa-zero,QA Zero,QA Goods,active,QA-OB-3,36000291452,8.00
qa-odd,QA Odd,QA Goods,active,QA-OB-4,INTERNAL-ONLY-CODE,8.00
qa-sci,QA Sci,QA Goods,active,QA-OB-5,8.5E+11,8.00
qa-blank,QA Blank,QA Goods,active,QA-OB-6,,8.00`;

  it("preview counts odd barcodes separately from blank and warns on those rows", async () => {
    const preview = await call(csv, "preview");
    expect(preview.status).toBe(200);
    expect(preview.body.canImport).toBe(true);
    expect(preview.body.summary.flaggedByReason).toEqual({ no_sku: 0, no_barcode: 1, odd_barcode: 2 });
    const byRow = new Map(preview.body.preview.map((r: { rowNumber: number; warnings: string[] }) => [r.rowNumber, r.warnings]));
    expect(byRow.get(5)).toEqual(['Barcode "INTERNAL-ONLY-CODE" is not a UPC/GTIN. Imported without a barcode.']);
    expect((byRow.get(6) as string[])[0]).toContain("scientific notation");
    expect(byRow.get(7)).toEqual([]);
  });

  it("import stores normalized barcodes in items.upc and null for odd ones", async () => {
    const imported = await call(csv, "import");
    expect(imported.status).toBe(200);
    const upcs = written.filter((w) => w.table === itemsTable).map((w) => [w.values.sku, w.values.upc ?? null]);
    expect(upcs).toEqual([
      ["QA-OB-1", "012345678905"],
      ["QA-OB-2", "036000291452"],
      ["QA-OB-3", "036000291452"],
      ["QA-OB-4", null],
      ["QA-OB-5", null],
      ["QA-OB-6", null],
    ]);
  });
});

describe("import summary: created vs genuinely updated brands and packages", () => {
  const HEADER = "brand_name,brand_description,manufacturer_name,package_name,package_size,package_unit,item_name,item_sku,item_price";

  it("a brand created earlier in the same import is not counted as updated", async () => {
    const csv = `${HEADER}
Sierra Nevada,,,6pk,12,oz,Pale Ale,SN-1,10.99
Sierra Nevada,Chico CA brewery,Sierra Nevada Brewing Co,6pk,12,oz,Torpedo,SN-2,11.99
Sierra Nevada,Chico CA brewery,,12pk,12,oz,Hazy Little Thing,SN-3,19.99`;
    const res = await call(csv, "import");
    expect(res.status).toBe(200);
    expect(res.body.result.brands).toEqual({ created: 1, updated: 0 });
    expect(res.body.result.packages).toEqual({ created: 2, updated: 0 });
  });

  it("an existing brand changed by several rows counts once; unchanged values don't count", async () => {
    existing.brands = [
      { id: "b-old", name: "Bell's", description: "Kalamazoo", manufacturerName: null },
      { id: "b-same", name: "Stone", description: "Escondido", manufacturerName: null },
    ];
    const csv = `${HEADER}
Bell's,Comstock MI,,6pk,12,oz,Two Hearted,BL-1,10.49
Bell's,Comstock MI,Bell's Brewery Inc,6pk,12,oz,Oberon,BL-2,10.49
Stone,Escondido,,6pk,12,oz,IPA,ST-1,10.99`;
    const res = await call(csv, "import");
    expect(res.status).toBe(200);
    expect(res.body.result.brands).toEqual({ created: 0, updated: 1 });
    // Bell's written twice (description, then manufacturer); Stone never.
    const brandUpdates = updates.filter((u) => u.table === brandsTable).map((u) => u.values);
    expect(brandUpdates).toHaveLength(2);
    expect(brandUpdates[0]).toMatchObject({ description: "Comstock MI" });
    expect(brandUpdates[1]).toMatchObject({ manufacturerName: "Bell's Brewery Inc" });
    expect(brandUpdates[1]).not.toHaveProperty("description");
  });

  it("an existing package changed by rows counts once", async () => {
    existing.brands = [{ id: "b-old", name: "Bell's", description: null, manufacturerName: null }];
    existing.packages = [{ id: "p-old", brandId: "b-old", name: "6pk", size: "12", unit: null, description: null }];
    const csv = `${HEADER}
Bell's,,,6pk,12,oz,Two Hearted,BL-1,10.49
Bell's,,,6pk,12,oz,Oberon,BL-2,10.49`;
    const res = await call(csv, "import");
    expect(res.body.result.packages).toEqual({ created: 0, updated: 1 });
    expect(updates.filter((u) => u.table === packagesTable)).toHaveLength(1);
  });
});
