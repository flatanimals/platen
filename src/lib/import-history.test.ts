import { describe, it, expect } from "vitest";
import {
  IMPORT_RETENTION,
  formatImportWhen,
  hasReview,
  historyResultText,
  importSourceLabel,
  isUuid,
  toHistoryRows,
} from "./import-history";
import { changedLine } from "./import-result";
import { terms } from "./terms";

describe("import history (#55)", () => {
  it("result wording comes from the shared result line, never '0 prices changed'", () => {
    expect(historyResultText({ itemsCreated: 1, pricesChanged: 3 })).toBe("3 prices changed · 1 new");
    expect(historyResultText({ itemsCreated: 4, pricesChanged: 0 })).toBe("4 new products");
    expect(historyResultText({ itemsCreated: 0, pricesChanged: 1 })).toBe("1 price changed");
    expect(historyResultText({ itemsCreated: 0, pricesChanged: 0 })).toBe("No price changes");
    for (const [c, p] of [[1, 3], [4, 0], [0, 1], [2, 2]]) {
      expect(historyResultText({ itemsCreated: c, pricesChanged: p })).toBe(changedLine({ created: c, pricesChanged: p }));
    }
  });

  it("only runs with changes or new items get a Review link", () => {
    expect(hasReview({ itemsCreated: 0, pricesChanged: 0 })).toBe(false);
    expect(hasReview({ itemsCreated: 1, pricesChanged: 0 })).toBe(true);
    const rows = toHistoryRows([
      { id: "b", format: "shopify", fileName: "products_export.csv", createdAt: new Date("2026-09-30T04:14:00Z"), itemsCreated: 0, pricesChanged: 0 },
      { id: "a", format: "platen", fileName: null, createdAt: new Date("2026-09-29T16:00:00Z"), itemsCreated: 0, pricesChanged: 2 },
    ]);
    expect(rows[0]).toMatchObject({ source: "Shopify CSV", result: "No price changes", reviewHref: null, latest: true });
    expect(rows[1]).toMatchObject({ source: "Platen CSV", reviewHref: "/dashboard/print/changed/a", latest: false });
  });

  it("formats When in ET with a label", () => {
    expect(formatImportWhen(new Date("2026-09-30T04:14:00Z"))).toBe("Sep 30 · 12:14 AM ET");
    expect(formatImportWhen(new Date("2026-12-01T17:05:00Z"))).toBe("Dec 1 · 12:05 PM ET");
  });

  it("never lists more than the retention count", () => {
    const many = Array.from({ length: 15 }, (_, i) => ({
      id: String(i), format: "platen", fileName: null, createdAt: new Date(), itemsCreated: 0, pricesChanged: 1,
    }));
    expect(toHistoryRows(many)).toHaveLength(IMPORT_RETENTION);
    expect(IMPORT_RETENTION).toBe(10);
  });

  it("labels sources and validates ids", () => {
    expect(importSourceLabel("other")).toBe("CSV");
    expect(isUuid("6fc75536-7e6c-4a18-bdd4-1c2169a96b14")).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
  });

  it("has skin wording for the empty state and footnote", () => {
    expect(terms("distributor").historyEmpty).toMatch(/price book/);
    expect(terms("retailer").historyEmpty).toMatch(/product exports/);
    expect(terms("retailer").historyFootnote).toBe("Platen keeps your last 10 imports.");
  });
});
