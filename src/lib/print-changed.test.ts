import { describe, it, expect } from "vitest";

interface PriceChange {
  itemId: string;
  oldPrice: string;
  newPrice: string;
}

function detectPriceChange(
  existingPrice: string,
  newPrice: string
): { changed: boolean; oldPrice: string; newPrice: string } {
  const oldPriceFormatted = parseFloat(existingPrice).toFixed(2);
  const newPriceFormatted = parseFloat(newPrice).toFixed(2);
  const changed = oldPriceFormatted !== newPriceFormatted;
  return { changed, oldPrice: oldPriceFormatted, newPrice: newPriceFormatted };
}

function collectPriceChanges(
  existingItems: Map<string, { id: string; price: string }>,
  importRows: Array<{ sku: string; price: string }>
): PriceChange[] {
  const priceChanges: PriceChange[] = [];

  for (const row of importRows) {
    const skuLower = row.sku.toLowerCase().trim();
    const existingItem = existingItems.get(skuLower);

    if (existingItem) {
      const result = detectPriceChange(existingItem.price, row.price);
      if (result.changed) {
        priceChanges.push({
          itemId: existingItem.id,
          oldPrice: result.oldPrice,
          newPrice: result.newPrice,
        });
      }
    }
  }

  return priceChanges;
}

describe("detectPriceChange", () => {
  it("detects price increase", () => {
    const result = detectPriceChange("19.99", "21.99");
    expect(result.changed).toBe(true);
    expect(result.oldPrice).toBe("19.99");
    expect(result.newPrice).toBe("21.99");
  });

  it("detects price decrease", () => {
    const result = detectPriceChange("24.99", "19.99");
    expect(result.changed).toBe(true);
    expect(result.oldPrice).toBe("24.99");
    expect(result.newPrice).toBe("19.99");
  });

  it("returns no change for same price", () => {
    const result = detectPriceChange("19.99", "19.99");
    expect(result.changed).toBe(false);
  });

  it("handles price with extra decimal places", () => {
    const result = detectPriceChange("19.99", "19.990");
    expect(result.changed).toBe(false);
  });

  it("handles price with fewer decimal places", () => {
    const result = detectPriceChange("20.00", "20");
    expect(result.changed).toBe(false);
  });

  it("handles integer prices", () => {
    const result = detectPriceChange("20", "21");
    expect(result.changed).toBe(true);
    expect(result.oldPrice).toBe("20.00");
    expect(result.newPrice).toBe("21.00");
  });

  it("normalizes prices to 2 decimal places", () => {
    const result = detectPriceChange("19.994", "19.996");
    expect(result.changed).toBe(true);
    expect(result.oldPrice).toBe("19.99");
    expect(result.newPrice).toBe("20.00");
  });

  it("detects small price change", () => {
    const result = detectPriceChange("19.98", "19.99");
    expect(result.changed).toBe(true);
  });
});

describe("collectPriceChanges", () => {
  it("collects price changes from matching SKUs", () => {
    const existingItems = new Map([
      ["sku-001", { id: "item-1", price: "19.99" }],
      ["sku-002", { id: "item-2", price: "24.99" }],
      ["sku-003", { id: "item-3", price: "14.99" }],
    ]);

    const importRows = [
      { sku: "SKU-001", price: "21.99" },
      { sku: "SKU-002", price: "24.99" },
      { sku: "SKU-003", price: "12.99" },
    ];

    const changes = collectPriceChanges(existingItems, importRows);

    expect(changes).toHaveLength(2);
    expect(changes[0]).toEqual({
      itemId: "item-1",
      oldPrice: "19.99",
      newPrice: "21.99",
    });
    expect(changes[1]).toEqual({
      itemId: "item-3",
      oldPrice: "14.99",
      newPrice: "12.99",
    });
  });

  it("is case-insensitive for SKU matching", () => {
    const existingItems = new Map([
      ["sku-abc", { id: "item-1", price: "10.00" }],
    ]);

    const importRows = [{ sku: "SKU-ABC", price: "15.00" }];

    const changes = collectPriceChanges(existingItems, importRows);
    expect(changes).toHaveLength(1);
    expect(changes[0].itemId).toBe("item-1");
  });

  it("returns empty array when no prices changed", () => {
    const existingItems = new Map([
      ["sku-001", { id: "item-1", price: "19.99" }],
    ]);

    const importRows = [{ sku: "SKU-001", price: "19.99" }];

    const changes = collectPriceChanges(existingItems, importRows);
    expect(changes).toHaveLength(0);
  });

  it("ignores new items not in existing catalog", () => {
    const existingItems = new Map([
      ["sku-001", { id: "item-1", price: "19.99" }],
    ]);

    const importRows = [
      { sku: "SKU-001", price: "21.99" },
      { sku: "SKU-NEW", price: "29.99" },
    ];

    const changes = collectPriceChanges(existingItems, importRows);
    expect(changes).toHaveLength(1);
    expect(changes[0].itemId).toBe("item-1");
  });

  it("handles empty import rows", () => {
    const existingItems = new Map([
      ["sku-001", { id: "item-1", price: "19.99" }],
    ]);

    const changes = collectPriceChanges(existingItems, []);
    expect(changes).toHaveLength(0);
  });

  it("handles empty existing items", () => {
    const existingItems = new Map<string, { id: string; price: string }>();

    const importRows = [{ sku: "SKU-001", price: "19.99" }];

    const changes = collectPriceChanges(existingItems, importRows);
    expect(changes).toHaveLength(0);
  });
});

describe("price change direction", () => {
  function getDirection(oldPrice: string, newPrice: string): "up" | "down" {
    return parseFloat(newPrice) > parseFloat(oldPrice) ? "up" : "down";
  }

  it("identifies price increase as 'up'", () => {
    expect(getDirection("19.99", "21.99")).toBe("up");
  });

  it("identifies price decrease as 'down'", () => {
    expect(getDirection("21.99", "19.99")).toBe("down");
  });

  it("handles edge case of small increase", () => {
    expect(getDirection("19.98", "19.99")).toBe("up");
  });

  it("handles edge case of small decrease", () => {
    expect(getDirection("19.99", "19.98")).toBe("down");
  });
});

describe("project creation from price changes", () => {
  function formatProjectName(date: Date): string {
    const dateStr = date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
    });
    return `Changed prices · ${dateStr}`;
  }

  it("generates project name with current date", () => {
    // Local-time constructor: "2026-09-30" would parse as UTC and shift a day west of UTC.
    const date = new Date(2026, 8, 30);
    const name = formatProjectName(date);
    expect(name).toBe("Changed prices · Sep 30");
  });

  it("uses sensible default name format", () => {
    const name = formatProjectName(new Date());
    expect(name).toMatch(/^Changed prices · \w+ \d+$/);
  });
});

describe("re-import idempotency", () => {
  it("produces same number of price changes on identical re-import", () => {
    const existingItems = new Map([
      ["sku-001", { id: "item-1", price: "19.99" }],
      ["sku-002", { id: "item-2", price: "24.99" }],
    ]);

    const importRows = [
      { sku: "SKU-001", price: "21.99" },
      { sku: "SKU-002", price: "22.99" },
    ];

    const firstImport = collectPriceChanges(existingItems, importRows);
    const secondImport = collectPriceChanges(existingItems, importRows);

    expect(firstImport).toHaveLength(secondImport.length);
    expect(firstImport[0].oldPrice).toBe(secondImport[0].oldPrice);
    expect(firstImport[0].newPrice).toBe(secondImport[0].newPrice);
  });

  it("after updating prices, second import shows no changes", () => {
    const initialItems = new Map([
      ["sku-001", { id: "item-1", price: "19.99" }],
    ]);

    const importRows = [{ sku: "SKU-001", price: "21.99" }];

    const firstChanges = collectPriceChanges(initialItems, importRows);
    expect(firstChanges).toHaveLength(1);

    const updatedItems = new Map([
      ["sku-001", { id: "item-1", price: "21.99" }],
    ]);

    const secondChanges = collectPriceChanges(updatedItems, importRows);
    expect(secondChanges).toHaveLength(0);
  });
});
