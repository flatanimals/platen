/**
 * Tag order end to end against Postgres: import a CSV batch, make a project
 * from it, then read the order the in-app preview shows and the order both PDF
 * paths (sync route and worker job) print, twice each. All must equal the CSV
 * row order, which is deliberately not alphabetical and not UUID order.
 *
 * Needs DATABASE_URL pointing at a migrated Platen database, for example
 *   DATABASE_URL=... npx vitest run src/lib/projects/tag-order.db.test.ts
 * Skipped when DATABASE_URL is unset (the CI unit job has no Postgres). Uses a
 * throwaway account that is deleted (cascade) afterwards.
 */
import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import { NextRequest } from "next/server";
import { randomUUID } from "crypto";

const state = vi.hoisted(() => ({ accountId: "", printed: [] as string[][] }));

vi.mock("@/lib/auth", () => ({
  auth: async () => ({ user: { id: "user-tag-order", accountId: state.accountId } }),
}));
// Capture what each PDF path would print instead of launching Chromium.
vi.mock("@/lib/pdf", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/pdf")>();
  return {
    ...actual,
    generatePDF: async (tags: { name: string }[]) => {
      state.printed.push(tags.map((t) => t.name));
      return Buffer.from("%PDF-fake");
    },
  };
});
vi.mock("@/lib/storage", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/storage")>();
  return { ...actual, getStorage: () => ({ put: async () => undefined }) };
});
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound");
  },
}));

const hasDb = !!process.env.DATABASE_URL;

// Tag names (brand + item) in CSV order: not alphabetical (Allagash/Bell's/
// Dogfish would sort first) and not the order UUIDs happen to fall in.
const CSV_ORDER = [
  "Sierra Nevada Pale Ale",
  "Dogfish Head 60 Minute IPA",
  "Bell's Two Hearted",
  "Founders All Day IPA",
  "Allagash White",
  "Lagunitas IPA",
  "Stone IPA",
  "Bell's Oberon",
];
const CSV = [
  "brand_name,brand_description,package_name,item_name,item_sku,item_price",
  "Sierra Nevada,,6pk 12oz,Pale Ale,TO-01,10.99",
  "Dogfish Head,,6pk 12oz,60 Minute IPA,TO-02,11.99",
  "Bell's,Kalamazoo,6pk 12oz,Two Hearted,TO-03,10.49",
  "Founders,,15pk 12oz,All Day IPA,TO-04,17.99",
  "Allagash,,4pk 16oz,White,TO-05,12.99",
  "Lagunitas,,6pk 12oz,IPA,TO-06,9.99",
  "Stone,,6pk 12oz,IPA,TO-07,10.99",
  "Bell's,Comstock MI,6pk 12oz,Oberon,TO-08,10.49",
].join("\n");

function findProp(node: unknown, prop: string): unknown {
  if (!node || typeof node !== "object") return undefined;
  if (Array.isArray(node)) {
    for (const n of node) {
      const v = findProp(n, prop);
      if (v !== undefined) return v;
    }
    return undefined;
  }
  const props = (node as { props?: Record<string, unknown> }).props;
  if (!props) return undefined;
  if (prop in props) return props[prop];
  return findProp(props.children, prop);
}

describe.skipIf(!hasDb)("tag order: preview = sync PDF = worker PDF = CSV row order", () => {
  let db: typeof import("@/db").db;
  let schema: typeof import("@/db/schema");
  let eq: typeof import("drizzle-orm").eq;
  let projectId = "";
  let itemIds: Record<string, string> = {};
  let importBody: any;

  beforeAll(async () => {
    ({ db } = await import("@/db"));
    schema = await import("@/db/schema");
    ({ eq } = await import("drizzle-orm"));
    state.accountId = randomUUID();
    await db.insert(schema.accounts).values({ id: state.accountId, name: "vitest tag order" });

    const { POST: importPost } = await import("@/app/api/import/route");
    const form = new FormData();
    form.append("file", new File([CSV], "beer.csv", { type: "text/csv" }));
    form.append("action", "import");
    const res = await importPost(new NextRequest("http://localhost/api/import", { method: "POST", body: form }));
    importBody = await res.json();
    expect(res.status).toBe(200);

    const saved = await db.select().from(schema.items).where(eq(schema.items.accountId, state.accountId));
    // Map tag name -> item id via SKU (TO-01 is CSV_ORDER[0], ...).
    itemIds = Object.fromEntries(saved.map((i) => [CSV_ORDER[Number(i.sku.slice(3)) - 1], i.id]));

    // Pick the items in a scrambled order: the project must still follow the CSV.
    const { POST: printPost } = await import("@/app/api/imports/[id]/print-project/route");
    const scrambled = [...CSV_ORDER].reverse().map((n) => itemIds[n]);
    const pr = await printPost(
      new NextRequest("http://localhost/x", { method: "POST", body: JSON.stringify({ itemIds: scrambled }) }),
      { params: { id: importBody.result.importId } }
    );
    const prBody = await pr.json();
    expect(pr.status).toBe(200);
    projectId = prBody.project.id;
  });

  afterAll(async () => {
    if (state.accountId) await db.delete(schema.accounts).where(eq(schema.accounts.id, state.accountId));
  });

  it("the import records each item's CSV row", async () => {
    const rows = await db
      .select()
      .from(schema.importPriceChanges)
      .where(eq(schema.importPriceChanges.importId, importBody.result.importId));
    const byItem = Object.fromEntries(rows.map((r) => [r.itemId, r.rowIndex]));
    expect(CSV_ORDER.map((n) => byItem[itemIds[n]])).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  });

  it("preview, sync PDF and worker PDF print in CSV order, identically, every time", async () => {
    const { default: PreviewPage } = await import("@/app/dashboard/projects/[id]/preview/page");
    const { GET: pdfGet } = await import("@/app/api/projects/[id]/pdf/route");
    const { registerPdfRenderHandler } = await import("@/lib/jobs/handlers/pdf-render");
    const { getHandler } = await import("@/lib/jobs/worker");
    const { JOB_TYPES } = await import("@/lib/jobs/types");
    registerPdfRenderHandler();
    const handler = getHandler(JOB_TYPES.PDF_RENDER)!;

    const previewOrder = async () => {
      const el = await PreviewPage({ params: { id: projectId } });
      return (findProp(el, "tags") as { name: string }[]).map((t) => t.name);
    };
    const syncOrder = async () => {
      state.printed = [];
      const res = await pdfGet(new NextRequest(`http://localhost/api/projects/${projectId}/pdf`), {
        params: { id: projectId },
      });
      expect(res.status).toBe(200);
      return state.printed[0];
    };
    const workerOrder = async () => {
      state.printed = [];
      const result = await handler({
        id: randomUUID(),
        payload: {
          projectId,
          accountId: state.accountId,
          templateId: "shelf-300",
          themeId: "standard-split",
          colorPresetId: "default",
        },
      } as any);
      expect(result.success, result.error).toBe(true);
      return state.printed[0];
    };

    const runs = [
      await previewOrder(),
      await syncOrder(),
      await workerOrder(),
      await previewOrder(),
      await syncOrder(),
      await workerOrder(),
    ];
    for (const r of runs) expect(r).toEqual(CSV_ORDER);
    expect(runs[0][0]).toBe("Sierra Nevada Pale Ale");
  });

  it("Add items keeps the order the items were picked in", async () => {
    const [proj] = await db
      .insert(schema.projects)
      .values({ accountId: state.accountId, name: "picked order" })
      .returning();
    const picked = ["Stone IPA", "Allagash White", "Sierra Nevada Pale Ale", "Bell's Oberon"];
    const { POST: addPost } = await import("@/app/api/projects/[id]/items/route");
    const res = await addPost(
      new NextRequest("http://localhost/x", {
        method: "POST",
        body: JSON.stringify({ itemIds: picked.map((n) => itemIds[n]), quantity: 1 }),
      }),
      { params: { id: proj.id } }
    );
    expect(res.status).toBe(200);
    const { loadProjectTags } = await import("./project-tags");
    const loaded = await loadProjectTags(proj.id, state.accountId);
    expect(loaded!.tags.map((t) => t.name)).toEqual(picked);
  });
});
