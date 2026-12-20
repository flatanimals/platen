import { describe, it, expect } from "vitest";
import { randomUUID } from "crypto";
import {
  createPlatenService,
  MemoryPlatenStore,
  PlatenServiceError,
  resolveSafeOutputPath,
  validateCatalogCsv,
} from "./index";

const H =
  "manufacturer_name,brand_name,brand_description,package_name,package_size,package_unit,package_description,item_name,item_sku,item_price,item_upc,item_description";

const CLEAN_CSV = `${H}
Valley Craft Brewing,Valley Craft,Regional craft,6/12oz Bottles,6,btl,,Pale Ale,VC-PA-6PK,9.99,400000100001,Flagship
`;

describe("validateCatalogCsv", () => {
  it("reports anomalies on messy distributor CSV without needing a DB", () => {
    const csv = `${H}
Oak & Iron,Oak & Iron,,6/12oz,6,btl,,Brown Ale,OI-BRN-6,,400000100155,
`;
    const result = validateCatalogCsv({ csvContent: csv });
    expect(result.canImport).toBe(false);
    expect(result.errors.some((e) => e.field === "item_price")).toBe(true);
    expect(result.anomalies.length).toBeGreaterThan(0);
  });

  it("throws structured error on empty csvContent", () => {
    expect(() => validateCatalogCsv({ csvContent: "  " })).toThrow(PlatenServiceError);
    try {
      validateCatalogCsv({ csvContent: "  " });
    } catch (err) {
      const e = err as PlatenServiceError;
      expect(e.code).toBe("INVALID_ARGUMENT");
      expect(e.field).toBe("csvContent");
      expect(e.hint).toBeTruthy();
    }
  });
});

describe("importCatalogCsv dryRun safety", () => {
  it("defaults dryRun true and does not mutate the store", async () => {
    const accountId = randomUUID();
    const store = new MemoryPlatenStore([accountId]);
    const service = createPlatenService(store);

    const result = await service.importCatalogCsv({
      accountId,
      csvContent: CLEAN_CSV,
    });

    expect(result.dryRun).toBe(true);
    expect(result.mutated).toBe(false);
    expect(result.canImport).toBe(true);
    expect(result.preview.items.created).toBe(1);
    expect(store.didMutate()).toBe(false);
    expect(store.items).toHaveLength(0);
  });

  it("mutates only when dryRun is false", async () => {
    const accountId = randomUUID();
    const store = new MemoryPlatenStore([accountId]);
    const service = createPlatenService(store);

    await service.importCatalogCsv({
      accountId,
      csvContent: CLEAN_CSV,
      dryRun: false,
    });

    expect(store.didMutate()).toBe(true);
    expect(store.items).toHaveLength(1);
    expect(store.items[0].sku).toBe("VC-PA-6PK");
  });
});

describe("tenant scoping", () => {
  it("requires accountId with a self-correction hint", async () => {
    const store = new MemoryPlatenStore();
    const service = createPlatenService(store);
    await expect(service.searchCatalog({ accountId: "" as never })).rejects.toMatchObject({
      code: "INVALID_ARGUMENT",
      field: "accountId",
    });
  });

  it("rejects cross-tenant item ids on create_tag_project", async () => {
    const accountA = randomUUID();
    const accountB = randomUUID();
    const store = new MemoryPlatenStore([accountA, accountB]);
    store.items.push({
      id: randomUUID(),
      accountId: accountB,
      packageId: null,
      name: "Other tenant item",
      sku: "B-1",
      price: "1.00",
      upc: null,
      description: null,
      externalId: null,
    });
    const service = createPlatenService(store);
    const foreignId = store.items[0].id;

    try {
      await service.createTagProject({
        accountId: accountA,
        name: "Tags",
        items: [{ itemId: foreignId, quantity: 1 }],
      });
      expect.fail("should have thrown");
    } catch (err) {
      const e = err as PlatenServiceError;
      expect(e.code).toBe("TENANT_MISMATCH");
      expect(e.field).toBe("items");
      expect(e.hint).toMatch(/search_catalog/);
      expect((e.details as { missingItemIds: string[] }).missingItemIds).toContain(foreignId);
    }
  });
});

describe("search + project + pdf flow (memory)", () => {
  it("imports, searches, creates a project, and generates PDF metadata", async () => {
    const accountId = randomUUID();
    const store = new MemoryPlatenStore([accountId]);
    const service = createPlatenService(store, {
      generatePdf: async () => Buffer.from("%PDF-fake"),
    });

    await service.importCatalogCsv({
      accountId,
      csvContent: CLEAN_CSV,
      dryRun: false,
    });

    const found = await service.searchCatalog({
      accountId,
      query: "VC-PA",
      types: ["item"],
    });
    expect(found.total).toBe(1);
    const itemId = found.hits[0].id;

    const project = await service.createTagProject({
      accountId,
      name: "Door tags",
      items: [{ itemId, quantity: 2 }],
    });
    expect(project.addedCount).toBe(1);

    const pdf = await service.generateProjectPdf({
      accountId,
      projectId: project.project.id,
    });
    expect(pdf.byteSize).toBeGreaterThan(0);
    expect(pdf.tagCount).toBe(2);
    expect(pdf.outputPath.endsWith(".pdf")).toBe(true);
    expect(pdf.pageCount).toBeGreaterThanOrEqual(1);
  });
});

describe("resolveSafeOutputPath", () => {
  it("rejects paths outside allowed roots", () => {
    expect(() => resolveSafeOutputPath("/etc/passwd.pdf")).toThrow(PlatenServiceError);
  });
});
