import { describe, it, expect } from "vitest";
import { mapProjectItemToTagData, mapProjectItemsToTags } from "./tag-data";
import { generateThemedTagCellHTML } from "./html";
import { getDefaultTemplate } from "./registry";

describe("mapProjectItemToTagData", () => {
  it("maps item with real SKU correctly", () => {
    const projectItem = {
      itemId: "item-1",
      item: {
        name: "Test Product",
        sku: "REAL-SKU-001",
        skuGenerated: false,
        price: "19.99",
        package: {
          name: "Test Package",
          brand: {
            name: "Test Brand",
          },
        },
      },
      quantity: "2",
    };

    const tagData = mapProjectItemToTagData(projectItem);

    expect(tagData.sku).toBe("REAL-SKU-001");
    expect(tagData.name).toBe("Test Brand Test Product");
    expect(tagData.price).toBe("19.99");
    expect(tagData.brand).toBe("Test Brand");
    expect(tagData.package).toBe("Test Package");
    expect(tagData.quantity).toBe(2);
  });

  it("prints the package line when the package name equals the brand but isDefault is false", () => {
    const projectItem = {
      itemId: "item-seeded",
      item: {
        name: "Simple Single Variant Product",
        sku: "SSV-1",
        skuGenerated: false,
        price: "9.00",
        description: null,
        package: { name: "Minimal Co", isDefault: false, brand: { name: "Minimal Co" } },
      },
      quantity: "1",
    };

    const tagData = mapProjectItemToTagData(projectItem);
    expect(tagData.brand).toBe("Minimal Co");
    expect(tagData.package).toBe("Minimal Co");
    expect(tagData.description).toBe("Minimal Co");

    const html = generateThemedTagCellHTML(tagData, getDefaultTemplate());
    expect(html).toContain("tag-package");
  });

  it("hides the package line when isDefault is true (Shopify Default Title, #44)", () => {
    const projectItem = {
      itemId: "item-dt",
      item: {
        name: "No SKU No Barcode",
        sku: "NSNB-1",
        skuGenerated: false,
        price: "22.00",
        description: null,
        package: { name: "Minimal Co", isDefault: true, brand: { name: "Minimal Co" } },
      },
      quantity: "1",
    };

    const tagData = mapProjectItemToTagData(projectItem);
    expect(tagData.brand).toBe("Minimal Co");
    expect(tagData.name).toBe("Minimal Co No SKU No Barcode");
    expect(tagData.package).toBeUndefined();
    expect(tagData.description).toBeNull();

    const html = generateThemedTagCellHTML(tagData, getDefaultTemplate());
    // Since #43 the identity line shows the item name; a default package
    // adds no package text to it.
    expect(html).toMatch(/class="tag-package"[^>]*>No SKU No Barcode<\/div>/);
    expect(html).not.toContain("·");
    expect(html).toContain("Minimal Co");
  });

  it("maps item with generated SKU to empty string", () => {
    const projectItem = {
      itemId: "item-2",
      item: {
        name: "No SKU Product",
        sku: "GENERATED-HANDLE-OPTIONS",
        skuGenerated: true,
        price: "24.99",
        package: {
          name: "Package",
          brand: {
            name: "Brand",
          },
        },
      },
      quantity: "1",
    };

    const tagData = mapProjectItemToTagData(projectItem);

    expect(tagData.sku).toBe("");
    expect(tagData.name).toBe("Brand No SKU Product");
  });

  it("applies retail price when provided", () => {
    const projectItem = {
      itemId: "item-3",
      item: {
        name: "Product",
        sku: "SKU-003",
        skuGenerated: false,
        price: "10.00",
        package: null,
      },
      quantity: "1",
    };

    const tagData = mapProjectItemToTagData(projectItem, {
      retailPriceMap: { "item-3": "8.50" },
    });

    expect(tagData.price).toBe("8.50");
  });
});

describe("mapProjectItemsToTags", () => {
  it("maps multiple items correctly", () => {
    const items = [
      {
        itemId: "1",
        item: {
          name: "Product A",
          sku: "SKU-A",
          skuGenerated: false,
          price: "10.00",
          package: null,
        },
        quantity: "1",
      },
      {
        itemId: "2",
        item: {
          name: "Product B",
          sku: "GENERATED-B",
          skuGenerated: true,
          price: "20.00",
          package: null,
        },
        quantity: "2",
      },
    ];

    const tags = mapProjectItemsToTags(items);

    expect(tags).toHaveLength(2);
    expect(tags[0].sku).toBe("SKU-A");
    expect(tags[1].sku).toBe("");
  });
});

describe("generated SKU tag rendering", () => {
  const template = getDefaultTemplate();

  it("renders tag with real SKU showing the SKU", () => {
    const tagData = {
      name: "Test Product",
      sku: "REAL-SKU-001",
      price: "19.99",
      brand: "Test Brand",
      package: "Test Package",
    };

    const html = generateThemedTagCellHTML(tagData, template);

    expect(html).toContain("REAL-SKU-001");
    expect(html).toContain("tag-sku");
  });

  it("renders tag with empty SKU without any SKU element", () => {
    const tagData = {
      name: "No SKU Product",
      sku: "",
      price: "24.99",
      brand: "Test Brand",
      package: "Test Package",
    };

    const html = generateThemedTagCellHTML(tagData, template);

    expect(html).not.toContain("tag-sku");
    expect(html).not.toContain("GENERATED");
    expect(html).toContain("Test Brand");
    expect(html).toContain("$24.99");
  });

  it("generated SKU item produces tag without SKU on shelf", () => {
    const projectItem = {
      itemId: "item-gen",
      item: {
        name: "Shopify Product",
        sku: "SHOPIFY-HANDLE-OPTION",
        skuGenerated: true,
        price: "15.00",
        package: {
          name: "750ml",
          brand: {
            name: "Wine Co",
          },
        },
      },
      quantity: "1",
    };

    const tagData = mapProjectItemToTagData(projectItem);
    const html = generateThemedTagCellHTML(tagData, template);

    expect(tagData.sku).toBe("");
    expect(html).not.toContain("SHOPIFY-HANDLE-OPTION");
    expect(html).not.toContain("tag-sku");
    expect(html).toContain("Wine Co");
    expect(html).toContain("$15.00");
  });

  it("real SKU item produces tag with SKU visible", () => {
    const projectItem = {
      itemId: "item-real",
      item: {
        name: "Product With SKU",
        sku: "WC-750-RED",
        skuGenerated: false,
        price: "25.00",
        package: {
          name: "750ml",
          brand: {
            name: "Wine Co",
          },
        },
      },
      quantity: "1",
    };

    const tagData = mapProjectItemToTagData(projectItem);
    const html = generateThemedTagCellHTML(tagData, template);

    expect(tagData.sku).toBe("WC-750-RED");
    expect(html).toContain("WC-750-RED");
    expect(html).toContain("tag-sku");
    expect(html).toContain("Wine Co");
    expect(html).toContain("$25.00");
  });
});
