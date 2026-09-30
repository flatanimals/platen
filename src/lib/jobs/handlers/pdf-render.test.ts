/**
 * The async PDF job must build tag data with the shared mapper
 * (mapProjectItemToTagData): generated SKUs never print, real SKUs do, and a
 * default (is_default) package is hidden. Same rules as the sync route/preview.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { TagData } from "@/lib/templates/html";

const findFirst = vi.fn();
const retailsFindMany = vi.fn();
const accountsFindFirst = vi.fn();
vi.mock("@/db", () => ({
  db: {
    query: {
      projects: { findFirst: (...a: unknown[]) => findFirst(...a) },
      retails: { findMany: (...a: unknown[]) => retailsFindMany(...a) },
      accounts: { findFirst: (...a: unknown[]) => accountsFindFirst(...a) },
    },
  },
}));

const generatePDF = vi.fn(async (_items: TagData[], _name: string, _opts: unknown) =>
  Buffer.from("%PDF-fake")
);
vi.mock("@/lib/pdf", async () => {
  const actual = await vi.importActual<typeof import("@/lib/pdf")>("@/lib/pdf");
  return {
    ...actual,
    generatePDF: (items: TagData[], name: string, opts: unknown) => generatePDF(items, name, opts),
  };
});

const put = vi.fn(async () => {});
vi.mock("@/lib/storage", async () => {
  const keys = await vi.importActual<typeof import("@/lib/storage/keys")>("@/lib/storage/keys");
  return { ...keys, getStorage: () => ({ put }) };
});

import { handlePdfRender } from "./pdf-render";
import { generateMultiPageHTML } from "@/lib/templates/html";
import { getDefaultTemplate } from "@/lib/templates/registry";
import type { Job, PdfRenderPayload } from "../types";

const ACCOUNT = "acc-1";
const brand = { name: "Threads & Co" };

function projectItem(
  itemId: string,
  item: { name: string; sku: string; skuGenerated: boolean; isDefault: boolean; packageName: string }
) {
  return {
    itemId,
    quantity: "1",
    item: {
      id: itemId,
      name: item.name,
      sku: item.sku,
      skuGenerated: item.skuGenerated,
      price: "24.99",
      description: null,
      package: { name: item.packageName, isDefault: item.isDefault, brand },
    },
  };
}

const project = {
  id: "proj-1",
  name: "Summer Sale",
  accountId: ACCOUNT,
  customerId: null,
  customer: null,
  projectItems: [
    projectItem("i-real", {
      name: "Classic Tee",
      sku: "TCT-S-WHT",
      skuGenerated: false,
      isDefault: false,
      packageName: "Small / White",
    }),
    projectItem("i-gen", {
      name: "Canvas Tote",
      sku: "shopify:canvas-tote:default-title",
      skuGenerated: true,
      isDefault: true,
      packageName: "Default Title",
    }),
  ],
};

function job(payload: Partial<PdfRenderPayload> = {}): Job<PdfRenderPayload> {
  return {
    id: "job-1",
    type: "pdf.render",
    accountId: ACCOUNT,
    userId: "user-1",
    payload: {
      projectId: "proj-1",
      accountId: ACCOUNT,
      templateId: "shelf-300",
      themeId: "standard-split",
      colorPresetId: "default",
      ...payload,
    },
    status: "running",
    priority: 0,
    attempts: 1,
    maxAttempts: 3,
    lastError: null,
    resultKey: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    scheduledAt: new Date(),
    startedAt: new Date(),
    completedAt: null,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  findFirst.mockResolvedValue(project);
  retailsFindMany.mockResolvedValue([]);
  accountsFindFirst.mockResolvedValue({ skin: "distributor" });
});

describe("async PDF render uses the shared tag mapper", () => {
  it("never passes a generated SKU, keeps a real one, hides default packages", async () => {
    const result = await handlePdfRender(job());
    expect(result.success).toBe(true);

    const tags = generatePDF.mock.calls[0][0];
    const real = tags.find((t) => t.name.includes("Classic Tee"))!;
    const gen = tags.find((t) => t.name.includes("Canvas Tote"))!;

    expect(real.sku).toBe("TCT-S-WHT");
    expect(real.package).toBe("Small / White");
    expect(real.brand).toBe("Threads & Co");

    expect(gen.sku).toBe("");
    expect(gen.package).toBeUndefined();
    expect(gen.brand).toBe("Threads & Co");
  });

  it("rendered HTML omits the generated SKU and default package but shows the real SKU", async () => {
    await handlePdfRender(job());
    const tags = generatePDF.mock.calls[0][0];
    const html = generateMultiPageHTML(tags, getDefaultTemplate(), "Summer Sale", {
      themeId: "standard-split",
    });

    expect(html).toContain("TCT-S-WHT");
    expect(html).not.toContain("shopify:canvas-tote:default-title");
    expect(html).not.toContain("Default Title");
  });

  it("keeps the mapper's output when a color preset is applied", async () => {
    await handlePdfRender(job({ colorPresetId: "sale-red" }));
    const tags = generatePDF.mock.calls[0][0];
    const gen = tags.find((t) => t.name.includes("Canvas Tote"))!;
    expect(gen.sku).toBe("");
    expect(gen.package).toBeUndefined();
  });

  it("loads full item, package and brand rows (skuGenerated, isDefault, brand)", async () => {
    await handlePdfRender(job());
    const query = findFirst.mock.calls[0][0] as any;
    const itemQuery = query.with.projectItems.with.item;
    // No column projection: all item/package columns (incl. sku_generated,
    // is_default) are loaded, and the brand relation is included.
    expect(itemQuery.columns).toBeUndefined();
    expect(itemQuery.with.package.columns).toBeUndefined();
    expect(itemQuery.with.package.with.brand).toBe(true);
  });
});

describe("async PDF render and per-store prices (#49)", () => {
  const withStore = { ...project, customerId: "cust-1", customer: { id: "cust-1", name: "Flagship" } };
  const storeRow = [{ itemId: "i-real", price: "9.99" }];

  it("distributor tenant prints the store price", async () => {
    findFirst.mockResolvedValue(withStore);
    retailsFindMany.mockResolvedValue(storeRow);
    await handlePdfRender(job());
    const tags = generatePDF.mock.calls[0][0];
    expect(tags.find((t) => t.name.includes("Classic Tee"))!.price).toContain("9.99");
  });

  it("retailer tenant ignores existing store prices and prints catalog", async () => {
    findFirst.mockResolvedValue(withStore);
    retailsFindMany.mockResolvedValue(storeRow);
    accountsFindFirst.mockResolvedValue({ skin: "retailer" });
    await handlePdfRender(job());
    const tags = generatePDF.mock.calls[0][0];
    const tee = tags.find((t) => t.name.includes("Classic Tee"))!;
    expect(tee.price).not.toContain("9.99");
    expect(tee.price).toContain("24.99");
    expect(retailsFindMany).not.toHaveBeenCalled();
  });
});
