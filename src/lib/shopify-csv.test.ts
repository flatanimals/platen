import { describe, it, expect } from "vitest";
import * as fs from "fs";
import * as path from "path";
import {
  isShopifyFormat,
  detectFormat,
  generateFallbackKey,
  generateExternalId,
  buildItemName,
  buildPackageName,
  parseShopifyCsv,
  transformShopifyToPlaten,
  parseBarcode,
  computeSummary,
  buildHeaderMap,
  shopifySkipBreakdown,
  resolvePackageLink,
} from "./shopify-csv";

describe("isShopifyFormat", () => {
  it("detects legacy Shopify format by column headers", () => {
    const legacyCsv = `Handle,Title,Vendor,Variant SKU,Variant Price,Variant Barcode
test-product,Test Product,Test Vendor,SKU-001,19.99,123456789012`;

    expect(isShopifyFormat(legacyCsv)).toBe(true);
  });

  it("detects current Shopify format by column headers", () => {
    const currentCsv = `URL handle,Title,Vendor,SKU,Price,Barcodes
test-product,Test Product,Test Vendor,SKU-001,19.99,123456789012`;

    expect(isShopifyFormat(currentCsv)).toBe(true);
  });

  it("rejects Platen format", () => {
    const platenCsv = `brand_name,package_name,item_name,item_sku,item_price
Test Brand,Test Package,Test Item,SKU-001,19.99`;

    expect(isShopifyFormat(platenCsv)).toBe(false);
  });

  it("handles case-insensitive column matching", () => {
    const shopifyCsv = `HANDLE,TITLE,VENDOR,VARIANT SKU,VARIANT PRICE,VARIANT BARCODE
test-product,Test Product,Test Vendor,SKU-001,19.99,123456789012`;

    expect(isShopifyFormat(shopifyCsv)).toBe(true);
  });
});

describe("detectFormat", () => {
  it("detects current format with URL handle", () => {
    const csv = `URL handle,Title,SKU,Price,Barcodes
test,Test,SKU-001,19.99,123`;
    expect(detectFormat(csv)).toBe("current");
  });

  it("detects legacy format with Handle and Variant SKU", () => {
    const csv = `Handle,Title,Variant SKU,Variant Price
test,Test,SKU-001,19.99`;
    expect(detectFormat(csv)).toBe("legacy");
  });
});

describe("generateFallbackKey", () => {
  it("generates key from handle when no options", () => {
    const key = generateFallbackKey("my-test-product", []);
    expect(key).toBe("MY-TEST-PRODUCT-DEFAULT");
  });

  it("generates key from handle and options", () => {
    const key = generateFallbackKey("cotton-tee", ["Small", "Blue"]);
    expect(key).toBe("COTTON-TEE-SMALL-BLUE");
  });

  it("handles special characters in handle", () => {
    const key = generateFallbackKey("product!!!@@@###", ["Option"]);
    expect(key).toBe("PRODUCT-OPTION");
  });

  it("truncates long handles", () => {
    const key = generateFallbackKey("this-is-a-very-long-product-handle-that-should-be-truncated", []);
    expect(key.length).toBeLessThanOrEqual(50);
  });

  it("filters Default Title from options", () => {
    const key = generateFallbackKey("product", ["Default Title"]);
    expect(key).toBe("PRODUCT-DEFAULT");
  });
});

describe("generateExternalId", () => {
  it("generates external ID from handle only when no options", () => {
    expect(generateExternalId("my-product", [])).toBe("shopify:my-product");
    expect(generateExternalId("my-product", ["Default Title"])).toBe("shopify:my-product");
  });

  it("includes options in external ID", () => {
    expect(generateExternalId("my-product", ["Small", "Blue"])).toBe("shopify:my-product:Small:Blue");
  });
});

describe("buildItemName", () => {
  it("returns title only when no options", () => {
    expect(buildItemName("Cotton T-Shirt", [])).toBe("Cotton T-Shirt");
  });

  it("combines title with single option", () => {
    expect(buildItemName("Cotton T-Shirt", ["Small"])).toBe("Cotton T-Shirt - Small");
  });

  it("combines title with multiple options", () => {
    expect(buildItemName("Cotton T-Shirt", ["Small", "Blue"])).toBe("Cotton T-Shirt - Small / Blue");
  });

  it("filters Default Title from options", () => {
    expect(buildItemName("Simple Product", ["Default Title"])).toBe("Simple Product");
  });

  it("filters empty options", () => {
    expect(buildItemName("Cotton T-Shirt", ["Small", "", "Blue"])).toBe("Cotton T-Shirt - Small / Blue");
  });
});

describe("buildPackageName", () => {
  it("returns null when no real options", () => {
    expect(buildPackageName([])).toBeNull();
    expect(buildPackageName(["Default Title"])).toBeNull();
    expect(buildPackageName(["", ""])).toBeNull();
  });

  it("returns joined options when present", () => {
    expect(buildPackageName(["Small"])).toBe("Small");
    expect(buildPackageName(["750ml", "6pk"])).toBe("750ml / 6pk");
  });
});

describe("parseBarcode", () => {
  it("returns null for empty barcode", () => {
    expect(parseBarcode("")).toEqual({ value: null, flagged: false });
  });

  it("parses simple all-digit barcode", () => {
    expect(parseBarcode("123456789012")).toEqual({ value: "123456789012", flagged: false });
  });

  it("extracts upc: prefixed barcode first", () => {
    expect(parseBarcode("upc:111222333444;gtin:555666;INTERNAL")).toEqual({
      value: "111222333444",
      flagged: false,
    });
  });

  it("extracts gtin: when no upc", () => {
    expect(parseBarcode("gtin:555666777888;INTERNAL")).toEqual({
      value: "555666777888",
      flagged: false,
    });
  });

  it("extracts first digit-only value when no typed prefix", () => {
    expect(parseBarcode("INTERNAL;123456;ANOTHER")).toEqual({
      value: "123456",
      flagged: false,
    });
  });

  it("flags odd barcode format with no valid value, with a message naming it", () => {
    expect(parseBarcode("INTERNAL-ONLY-CODE")).toEqual({
      value: null,
      flagged: true,
      message: 'Barcode "INTERNAL-ONLY-CODE" is not a UPC/GTIN. Imported without a barcode.',
    });
  });
});

describe("parseBarcode normalization (#52)", () => {
  it("drops a leading apostrophe (spreadsheet text marker)", () => {
    expect(parseBarcode("'012345678905")).toEqual({ value: "012345678905", flagged: false });
    expect(parseBarcode("upc:'012345678905")).toEqual({ value: "012345678905", flagged: false });
    expect(parseBarcode("'upc:012345678905")).toEqual({ value: "012345678905", flagged: false });
  });

  it("removes spaces between digits", () => {
    expect(parseBarcode("0 12345 67890 5")).toEqual({ value: "012345678905", flagged: false });
    expect(parseBarcode("  012345678905  ")).toEqual({ value: "012345678905", flagged: false });
  });

  it("removes dashes between digits", () => {
    expect(parseBarcode("012-345-678905")).toEqual({ value: "012345678905", flagged: false });
    expect(parseBarcode("gtin:0-12345-67890-5")).toEqual({ value: "012345678905", flagged: false });
  });

  it("keeps leading zeros that are present", () => {
    expect(parseBarcode("012345678905")).toEqual({ value: "012345678905", flagged: false });
    expect(parseBarcode("00012345678905")).toEqual({ value: "00012345678905", flagged: false });
  });

  it("restores a lost leading zero when the padded value is a valid UPC-A", () => {
    expect(parseBarcode("12345678905")).toEqual({
      value: "012345678905",
      flagged: false,
      note: 'Barcode "12345678905" had lost its leading zero; stored as "012345678905".',
    });
  });

  it("leaves an 11-digit value alone when the padded value fails the check digit", () => {
    expect(parseBarcode("12345678900")).toEqual({ value: "12345678900", flagged: false });
  });

  it("flags scientific notation instead of storing a truncated number", () => {
    const parsed = parseBarcode("8.5E+11");
    expect(parsed.value).toBeNull();
    expect(parsed.flagged).toBe(true);
    expect(parsed.message).toContain('"8.5E+11" is in scientific notation');
    expect(parseBarcode("upc:8.50123E+11").flagged).toBe(true);
  });

  it("does not flag a blank or whitespace-only cell", () => {
    expect(parseBarcode("   ")).toEqual({ value: null, flagged: false });
  });

  it("flags letters mixed with digits", () => {
    expect(parseBarcode("0123-ABC").flagged).toBe(true);
  });
});

describe("odd vs blank barcode flags (#52 part 2)", () => {
  const header = "URL handle,Title,Vendor,SKU,Barcodes,Price,Status";

  it("counts a non-barcode value as odd_barcode, not no_barcode, and warns on the row", () => {
    const result = parseShopifyCsv(`${header}
odd-barcode-test,Odd Barcode Test,Minimal Co,OBT-001,INTERNAL-ONLY-CODE,15.00,active`);
    expect(result.flagged.map((f) => f.reason)).toEqual(["odd_barcode"]);
    expect(result.items[0].upc).toBeNull();
    expect(result.items[0].warnings).toContain('Barcode "INTERNAL-ONLY-CODE" is not a UPC/GTIN. Imported without a barcode.');
    expect(computeSummary(result).flaggedByReason).toEqual({ no_sku: 0, no_barcode: 0, odd_barcode: 1 });
  });

  it("still counts a blank barcode as no_barcode", () => {
    const result = parseShopifyCsv(`${header}
a,A,V,A-1,,15.00,active`);
    expect(result.flagged.map((f) => f.reason)).toEqual(["no_barcode"]);
    expect(result.items[0].warnings).toEqual([]);
  });

  it("stores normalized values in upc without flagging them", () => {
    const result = parseShopifyCsv(`${header}
a,A,V,A-1,'012345678905,15.00,active
b,B,V,B-1,0 12345 67890 5,15.00,active
c,C,V,C-1,012-345-678905,15.00,active
d,D,V,D-1,12345678905,15.00,active
e,E,V,E-1,8.5E+11,15.00,active`);
    expect(result.items.map((i) => i.upc)).toEqual(["012345678905", "012345678905", "012345678905", "012345678905", null]);
    expect(result.flagged.map((f) => [f.rowNumber, f.reason])).toEqual([[6, "odd_barcode"]]);
    expect(result.items[3].warnings).toContain('Barcode "12345678905" had lost its leading zero; stored as "012345678905".');
    expect(result.items[4].warnings[0]).toContain("scientific notation");
  });

  it("flags the fixture's odd-barcode-test row as odd", () => {
    const csv = fs.readFileSync(path.join(process.cwd(), "src/fixtures/shopify-export-current.csv"), "utf-8");
    const result = parseShopifyCsv(csv);
    const row = result.flagged.find((f) => f.handle === "odd-barcode-test");
    expect(row?.reason).toBe("odd_barcode");
  });
});

describe("parseShopifyCsv", () => {
  describe("single-variant product", () => {
    it("parses a single-variant product", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Variant Barcode,Status
simple-product,Simple Product,Test Vendor,SKU-001,19.99,123456789012,active`;

      const result = parseShopifyCsv(csv);

      expect(result.products).toHaveLength(1);
      expect(result.products[0]).toMatchObject({
        handle: "simple-product",
        title: "Simple Product",
        vendor: "Test Vendor",
        status: "active",
      });
      expect(result.products[0].variants).toHaveLength(1);
      expect(result.products[0].variants[0]).toMatchObject({
        sku: "SKU-001",
        price: "19.99",
        barcode: "123456789012",
        skuGenerated: false,
      });
    });
  });

  describe("multi-variant product", () => {
    it("parses multi-row variants sharing Handle", () => {
      const csv = `Handle,Title,Vendor,Option1 Name,Option1 Value,Variant SKU,Variant Price,Variant Barcode,Status
cotton-tee,Cotton T-Shirt,Threads Co,Size,Small,TEE-S,24.99,111111111111,active
cotton-tee,,,Size,Medium,TEE-M,24.99,222222222222,active
cotton-tee,,,Size,Large,TEE-L,24.99,333333333333,active`;

      const result = parseShopifyCsv(csv);

      expect(result.products).toHaveLength(1);
      expect(result.products[0].title).toBe("Cotton T-Shirt");
      expect(result.products[0].variants).toHaveLength(3);
      expect(result.products[0].variants.map((v) => v.sku)).toEqual(["TEE-S", "TEE-M", "TEE-L"]);
    });

    it("handles multiple option columns", () => {
      const csv = `Handle,Title,Vendor,Option1 Name,Option1 Value,Option2 Name,Option2 Value,Variant SKU,Variant Price,Status
cotton-tee,Cotton T-Shirt,Threads Co,Size,Small,Color,White,TEE-S-W,24.99,active
cotton-tee,,,Size,Small,Color,Black,TEE-S-B,24.99,active`;

      const result = parseShopifyCsv(csv);

      expect(result.products[0].variants).toHaveLength(2);
      expect(result.products[0].variants[0].optionValues).toEqual(["Small", "White", ""]);
      expect(result.products[0].variants[1].optionValues).toEqual(["Small", "Black", ""]);
    });
  });

  describe("blank SKU handling", () => {
    it("uses barcode as a hidden key (never a visible SKU) when Variant SKU is blank (#51)", () => {
      const csv = `Handle,Title,Vendor,Option1 Value,Variant SKU,Variant Price,Variant Barcode,Status
my-product,My Product,Test Vendor,Small,,19.99,123456789012,active`;

      const result = parseShopifyCsv(csv);

      expect(result.products[0].variants[0].skuGenerated).toBe(true);
      expect(result.products[0].variants[0].skuSource).toBe("barcode");
      expect(result.products[0].variants[0].barcode).toBe("123456789012");
      expect(result.products[0].variants[0].sku).toBe("123456789012");
    });

    it("generates fallback SKU when both SKU and barcode are blank", () => {
      const csv = `Handle,Title,Vendor,Option1 Value,Variant SKU,Variant Price,Variant Barcode,Status
my-product,My Product,Test Vendor,Small,,19.99,,active`;

      const result = parseShopifyCsv(csv);

      expect(result.products[0].variants[0].skuGenerated).toBe(true);
      expect(result.products[0].variants[0].skuSource).toBe("generated");
      expect(result.products[0].variants[0].sku).toBe("MY-PRODUCT-SMALL");
    });

    it("flags rows with no SKU", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Variant Barcode,Status
my-product,My Product,Test Vendor,,19.99,123456,active`;

      const result = parseShopifyCsv(csv);
      expect(result.flagged.some((f) => f.reason === "no_sku")).toBe(true);
    });
  });

  describe("blank barcode handling", () => {
    it("handles missing barcode gracefully", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Variant Barcode,Status
no-barcode,No Barcode Product,Test Vendor,NB-001,19.99,,active`;

      const result = parseShopifyCsv(csv);

      expect(result.products[0].variants[0].barcode).toBeNull();
      expect(result.flagged.some((f) => f.reason === "no_barcode")).toBe(true);
    });
  });

  describe("status handling - skip draft/archived", () => {
    it("skips draft products", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Status
draft-product,Draft Product,Test Vendor,DRAFT-001,19.99,draft`;

      const result = parseShopifyCsv(csv);

      expect(result.items).toHaveLength(0);
      expect(result.skipped.some((s) => s.reason === "draft")).toBe(true);
    });

    it("skips archived products", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Status
archived-product,Archived Product,Test Vendor,ARCH-001,19.99,archived`;

      const result = parseShopifyCsv(csv);

      expect(result.items).toHaveLength(0);
      expect(result.skipped.some((s) => s.reason === "archived")).toBe(true);
    });

    it("defaults to active for unknown status", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Status
unknown-status,Unknown Status,Test Vendor,UNK-001,19.99,something-else`;

      const result = parseShopifyCsv(csv);

      expect(result.items).toHaveLength(1);
      expect(result.items[0].status).toBe("active");
    });
  });

  describe("vendor/brand mapping", () => {
    it("maps Vendor to brand", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Status
product-1,Product 1,Brand A,SKU-A1,10.00,active
product-2,Product 2,Brand B,SKU-B1,20.00,active
product-3,Product 3,Brand A,SKU-A2,15.00,active`;

      const result = parseShopifyCsv(csv);
      const brands = new Set(result.items.map((i) => i.brandName));

      expect(brands.size).toBe(2);
      expect(brands.has("Brand A")).toBe(true);
      expect(brands.has("Brand B")).toBe(true);
    });

    it("uses 'Unbranded' when Vendor is empty", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Status
no-vendor-product,No Vendor Product,,SKU-001,10.00,active`;

      const result = parseShopifyCsv(csv);

      expect(result.products[0].vendor).toBe("Unbranded");
      expect(result.items[0].brandName).toBe("Unbranded");
    });
  });

  describe("blank price - skip row", () => {
    it("skips rows with no price", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Status
no-price,No Price Product,Test Vendor,NOP-001,,active`;

      const result = parseShopifyCsv(csv);

      expect(result.items).toHaveLength(0);
      expect(result.skipped.some((s) => s.reason === "no_price")).toBe(true);
    });

    it("never imports $0.00 for blank price", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Status
no-price,No Price Product,Test Vendor,NOP-001,,active`;

      const result = parseShopifyCsv(csv);

      expect(result.items).toHaveLength(0);
      expect(result.items.every((i) => i.price !== "0.00")).toBe(true);
    });
  });

  describe("image-only rows", () => {
    it("skips image-only rows silently", () => {
      const csv = `Handle,Title,Vendor,Option1 Value,Variant SKU,Variant Price,Image Src,Status
my-product,My Product,Test Vendor,,SKU-001,19.99,https://example.com/main.jpg,active
my-product,,,,,,https://example.com/alt.jpg,`;

      const result = parseShopifyCsv(csv);

      expect(result.items).toHaveLength(1);
      expect(result.skipped.some((s) => s.reason === "image_only")).toBe(true);
    });
  });

  describe("gift card filtering", () => {
    it("skips gift card products", () => {
      const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Gift Card,Status
gift-card,Store Gift Card,,GC-25,25.00,true,active`;

      const result = parseShopifyCsv(csv);

      expect(result.items).toHaveLength(0);
      expect(result.skipped.some((s) => s.reason === "gift_card")).toBe(true);
    });
  });

  describe("package mapping - Default Title means no package", () => {
    it("returns null package for Default Title options", () => {
      const csv = `Handle,Title,Vendor,Option1 Name,Option1 Value,Variant SKU,Variant Price,Status
simple,Simple Product,Test Vendor,Title,Default Title,SIMPLE-001,9.99,active`;

      const result = parseShopifyCsv(csv);

      expect(result.items[0].packageName).toBeNull();
    });

    it("creates package from real option values", () => {
      const csv = `Handle,Title,Vendor,Option1 Name,Option1 Value,Variant SKU,Variant Price,Status
coffee,Coffee,Roaster,Size,12 oz Bag,COFFEE-12,14.99,active`;

      const result = parseShopifyCsv(csv);

      expect(result.items[0].packageName).toBe("12 oz Bag");
    });
  });
});

describe("current format fixture", () => {
  it("parses current-format CSV with same results as legacy", () => {
    const currentCsv = `URL handle,Title,Vendor,Option1 name,Option1 value,SKU,Barcodes,Price,Compare-at price,Status
cotton-tee,Cotton Tee,Threads Co,Size,Small,TEE-S,123456789012,24.99,29.99,active
cotton-tee,,,,Medium,TEE-M,123456789013,24.99,29.99,active`;

    const result = parseShopifyCsv(currentCsv);

    expect(result.detectedFormat).toBe("current");
    expect(result.products).toHaveLength(1);
    expect(result.products[0].variants).toHaveLength(2);
    expect(result.products[0].variants[0].sku).toBe("TEE-S");
    expect(result.products[0].variants[0].compareAtPrice).toBe("29.99");
  });

  it("handles Barcodes with typed prefixes", () => {
    const csv = `URL handle,Title,Vendor,SKU,Barcodes,Price,Status
test,Test Product,Vendor,SKU-001,upc:111222333444;gtin:555666777888;INTERNAL-SKU,15.00,active`;

    const result = parseShopifyCsv(csv);

    expect(result.products[0].variants[0].barcode).toBe("111222333444");
  });
});

describe("quoted comma cell parsing", () => {
  it("parses quoted Tags cell correctly without shifting columns", () => {
    const csv = `Handle,Title,Vendor,Tags,Variant SKU,Variant Price,Status
test-product,Test Product,Test Vendor,"cotton, basics, t-shirt",SKU-001,24.99,active`;

    const result = parseShopifyCsv(csv);

    expect(result.products).toHaveLength(1);
    expect(result.products[0].variants[0].sku).toBe("SKU-001");
    expect(result.products[0].variants[0].price).toBe("24.99");
  });
});

describe("transformShopifyToPlaten", () => {
  it("transforms parse result to Platen import rows", () => {
    const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Variant Barcode,Variant Compare At Price,Status
test-product,Test Product,Test Vendor,SKU-001,19.99,123456789012,24.99,active`;

    const parseResult = parseShopifyCsv(csv);
    const transformed = transformShopifyToPlaten(parseResult);

    expect(transformed.rows).toHaveLength(1);
    expect(transformed.rows[0]).toMatchObject({
      brand_name: "Test Vendor",
      item_name: "Test Product",
      item_sku: "SKU-001",
      item_price: "19.99",
      item_upc: "123456789012",
      item_compare_at_price: "24.99",
    });
  });
});

describe("computeSummary", () => {
  it("counts skipped by reason", () => {
    const csv = `Handle,Title,Vendor,Variant SKU,Variant Price,Status
active,Active,Vendor,SKU-1,10.00,active
draft,Draft,Vendor,SKU-2,20.00,draft
archived,Archived,Vendor,SKU-3,30.00,archived
no-price,No Price,Vendor,SKU-4,,active`;

    const parseResult = parseShopifyCsv(csv);
    const summary = computeSummary(parseResult);

    expect(summary.skippedByReason.draft).toBe(1);
    expect(summary.skippedByReason.archived).toBe(1);
    expect(summary.skippedByReason.no_price).toBe(1);
    expect(summary.totalVariants).toBe(1);
  });
});

describe("re-import idempotency", () => {
  it("produces same SKUs on re-parse (idempotent mapping)", () => {
    const csv = `Handle,Title,Vendor,Option1 Value,Variant SKU,Variant Price,Status
product-a,Product A,Vendor,Small,SKU-A-S,10.00,active
product-b,Product B,Vendor,Large,,20.00,active`;

    const result1 = parseShopifyCsv(csv);
    const result2 = parseShopifyCsv(csv);

    expect(result1.products[0].variants[0].sku).toBe(result2.products[0].variants[0].sku);
    expect(result1.products[1].variants[0].sku).toBe(result2.products[1].variants[0].sku);
  });

  it("produces same external_ids on re-parse", () => {
    const csv = `Handle,Title,Vendor,Option1 Value,Variant SKU,Variant Price,Status
product-a,Product A,Vendor,Small,SKU-A-S,10.00,active
product-a,,,Medium,SKU-A-M,10.00,active`;

    const result1 = parseShopifyCsv(csv);
    const result2 = parseShopifyCsv(csv);

    expect(result1.products[0].variants[0].externalId).toBe(result2.products[0].variants[0].externalId);
    expect(result1.products[0].variants[1].externalId).toBe(result2.products[0].variants[1].externalId);
  });
});

describe("synthesized SKU never on tags", () => {
  it("marks skuGenerated flag when SKU is synthesized", () => {
    const csv = `Handle,Title,Vendor,Option1 Value,Variant SKU,Variant Price,Status
no-sku,Product Without SKU,Vendor,Small,,19.99,active`;

    const parseResult = parseShopifyCsv(csv);
    const transformed = transformShopifyToPlaten(parseResult);

    expect(transformed.rows[0].item_sku_generated).toBe(true);
    expect(parseResult.items[0].skuGenerated).toBe(true);
  });

  it("sets skuGenerated=false when real SKU is present", () => {
    const csv = `Handle,Title,Vendor,Option1 Value,Variant SKU,Variant Price,Status
with-sku,Product With SKU,Vendor,Small,REAL-SKU-001,19.99,active`;

    const parseResult = parseShopifyCsv(csv);
    const transformed = transformShopifyToPlaten(parseResult);

    expect(transformed.rows[0].item_sku_generated).toBe(false);
    expect(transformed.rows[0].item_sku).toBe("REAL-SKU-001");
    expect(parseResult.items[0].skuGenerated).toBe(false);
  });

  it("marks a barcode-derived key as generated so it is hidden and flagged (#51)", () => {
    const csv = `Handle,Title,Vendor,Option1 Value,Variant SKU,Variant Barcode,Variant Price,Status
no-sku-with-barcode,Product,,Small,,123456789012,19.99,active`;

    const parseResult = parseShopifyCsv(csv);
    const transformed = transformShopifyToPlaten(parseResult);

    expect(transformed.rows[0].item_sku_generated).toBe(true);
    expect(transformed.rows[0].item_sku).toBe("123456789012");
    expect(transformed.rows[0].item_upc).toBe("123456789012");
    expect(parseResult.items[0].warnings).not.toContain("SKU derived from barcode");
    expect(parseResult.items[0].skuSource).toBe("barcode");
  });
});

describe("fixture file tests", () => {
  // Issue #45: both repo fixtures must parse with no errors (the import UI
  // blocks on parseErrors), and every row must match the header column count.
  it.each(["shopify-export-sample.csv", "shopify-export-current.csv"])(
    "%s parses with no parse errors",
    (file) => {
      const csvContent = fs.readFileSync(
        path.join(process.cwd(), "src/fixtures", file),
        "utf-8"
      );
      const result = parseShopifyCsv(csvContent);
      expect(result.parseErrors).toEqual([]);
    }
  );

  it("current-format fixture keeps SKU, barcode and price in their columns", () => {
    const csvContent = fs.readFileSync(
      path.join(process.cwd(), "src/fixtures/shopify-export-current.csv"),
      "utf-8"
    );
    const result = parseShopifyCsv(csvContent);
    const twoLb = result.items.find((i) => i.sku === "OHB-2LB");
    expect(twoLb).toBeDefined();
    expect(twoLb!.upc).toBe("334567890124");
    expect(twoLb!.price).toBe("34.99");
    expect(twoLb!.compareAtPrice).toBe("39.99");
  });

  it("parses the legacy fixture file correctly", () => {
    const fixturePath = path.join(process.cwd(), "src/fixtures/shopify-export-sample.csv");
    const csvContent = fs.readFileSync(fixturePath, "utf-8");

    const result = parseShopifyCsv(csvContent);

    expect(result.detectedFormat).toBe("legacy");
    expect(result.items.length).toBeGreaterThan(0);

    expect(result.skipped.some((s) => s.reason === "draft")).toBe(true);
    expect(result.skipped.some((s) => s.reason === "archived")).toBe(true);
    expect(result.skipped.some((s) => s.reason === "no_price")).toBe(true);
    expect(result.skipped.some((s) => s.reason === "gift_card")).toBe(true);
    expect(result.skipped.some((s) => s.reason === "image_only")).toBe(true);
  });

  it("parses the current-format fixture file correctly", () => {
    const fixturePath = path.join(process.cwd(), "src/fixtures/shopify-export-current.csv");
    const csvContent = fs.readFileSync(fixturePath, "utf-8");

    const result = parseShopifyCsv(csvContent);

    expect(result.detectedFormat).toBe("current");

    const cottonTeeItems = result.items.filter((i) => i.externalId.startsWith("shopify:classic-cotton-tee"));
    expect(cottonTeeItems.length).toBe(4);

    expect(result.skipped.some((s) => s.reason === "draft")).toBe(true);
    expect(result.skipped.some((s) => s.reason === "archived")).toBe(true);
    expect(result.skipped.some((s) => s.reason === "no_price")).toBe(true);
    expect(result.skipped.some((s) => s.reason === "gift_card")).toBe(true);
  });
});

describe("vendor → brand for single- and multi-variant products (#44)", () => {
  const header = "URL handle,Title,Vendor,Option1 name,Option1 value,SKU,Price,Status";

  it("single-variant (Default Title) with a Vendor: brand = Vendor, no package", () => {
    const csv = `${header}
no-sku-no-barcode,No SKU No Barcode,Minimal Co,Title,Default Title,NSNB-1,22.00,active`;
    const parsed = parseShopifyCsv(csv);
    const [item] = parsed.items;
    expect(item.name).toBe("No SKU No Barcode");
    expect(item.brandName).toBe("Minimal Co");
    expect(item.brandName).not.toBe("No");
    // Default Title means no package: empty, never the text "Default Title".
    expect(item.packageName).toBeNull();
    const [row] = transformShopifyToPlaten(parsed).rows;
    expect(row.brand_name).toBe("Minimal Co");
    expect(row.package_name).toBe("");
    // The DB link is the brand-level package, so the brand survives the import.
    expect(resolvePackageLink(row.brand_name, row.package_name)).toEqual({ name: "Minimal Co", isDefault: true });
  });

  it("single-variant (Default Title) with a blank Vendor: brand = 'Unbranded', no package", () => {
    const csv = `${header}
product-without-sku,Product Without SKU,,Title,Default Title,PWS-1,15.00,active`;
    const parsed = parseShopifyCsv(csv);
    const [item] = parsed.items;
    expect(item.brandName).toBe("Unbranded");
    expect(item.brandName).not.toBe("Product");
    expect(item.packageName).toBeNull();
    const [row] = transformShopifyToPlaten(parsed).rows;
    expect(row.brand_name).toBe("Unbranded");
    expect(row.package_name).toBe("");
    expect(resolvePackageLink(row.brand_name, row.package_name)).toEqual({ name: "Unbranded", isDefault: true });
  });

  it("multi-variant: later rows with a blank Vendor cell inherit the first row's Vendor", () => {
    const csv = `${header}
tee,Classic Tee,Trendy Threads,Size,Small,TEE-S,20.00,active
tee,,,,Medium,TEE-M,20.00,
tee,,,,Large,TEE-L,22.00,`;
    const parsed = parseShopifyCsv(csv);
    const { items } = parsed;
    expect(items).toHaveLength(3);
    expect(items.map((i) => i.brandName)).toEqual(["Trendy Threads", "Trendy Threads", "Trendy Threads"]);
    expect(items.map((i) => i.packageName)).toEqual(["Small", "Medium", "Large"]);
    const rows = transformShopifyToPlaten(parsed).rows;
    expect(rows.map((r) => r.brand_name)).toEqual(["Trendy Threads", "Trendy Threads", "Trendy Threads"]);
    // Real options are real packages, never flagged as default.
    expect(rows.map((r) => resolvePackageLink(r.brand_name, r.package_name))).toEqual([
      { name: "Small", isDefault: false },
      { name: "Medium", isDefault: false },
      { name: "Large", isDefault: false },
    ]);
  });

  it("multi-variant with a blank Vendor on every row: all variants are 'Unbranded'", () => {
    const csv = `${header}
mug,Enamel Mug,,Color,Red,MUG-R,12.00,active
mug,,,,Blue,MUG-B,12.00,`;
    const rows = transformShopifyToPlaten(parseShopifyCsv(csv)).rows;
    expect(rows.map((r) => r.brand_name)).toEqual(["Unbranded", "Unbranded"]);
    expect(rows.map((r) => r.package_name)).toEqual(["Red", "Blue"]);
  });

  it("never emits 'Default Title' as a package in a mixed file", () => {
    const csv = `${header}
single,Simple Single Variant Product,Minimal Co,Title,Default Title,SSV-1,9.00,active
tee,Classic Tee,Trendy Threads,Size,Small,TEE-S,20.00,active
tee,,,,Medium,TEE-M,20.00,`;
    const rows = transformShopifyToPlaten(parseShopifyCsv(csv)).rows;
    expect(rows.map((r) => [r.brand_name, r.package_name])).toEqual([
      ["Minimal Co", ""],
      ["Trendy Threads", "Small"],
      ["Trendy Threads", "Medium"],
    ]);
    for (const r of rows) {
      expect(r.package_name).not.toMatch(/default title/i);
      expect(resolvePackageLink(r.brand_name, r.package_name).name).not.toMatch(/default title/i);
    }
  });
});

describe("price parsing in the Shopify parser (#48)", () => {
  const header = "URL handle,Title,Vendor,SKU,Price,Compare-at price,Status";

  it("normalizes '$8.00' and '1,234.5', skips blank, and rejects non-numeric prices by row", () => {
    const csv = `${header}
a,A,V,A-1,$8.00,,active
b,B,V,B-1,"1,234.5",,active
c,C,V,C-1,,,active
d,D,V,D-1,abc,,active
e,E,V,E-1,-3,,active`;
    const result = parseShopifyCsv(csv);
    expect(result.items.map((i) => [i.sku, i.price])).toEqual([
      ["A-1", "8.00"],
      ["B-1", "1234.50"],
    ]);
    expect(result.skipped.map((s) => [s.rowNumber, s.reason])).toEqual([[4, "no_price"]]);
    expect(result.invalid.map((r) => [r.rowNumber, r.field, r.value])).toEqual([
      [5, "price", "abc"],
      [6, "price", "-3"],
    ]);
  });

  it("drops a non-numeric compare-at price with a warning instead of blocking the row", () => {
    const csv = `${header}
a,A,V,A-1,8.00,$10.00,active
b,B,V,B-1,8.00,n/a,active`;
    const result = parseShopifyCsv(csv);
    expect(result.invalid).toEqual([]);
    expect(result.items.map((i) => i.compareAtPrice)).toEqual(["10.00", null]);
    expect(result.items[1].warnings.join(" ")).toContain("Compare-at price ignored");
  });
});

describe("duplicate SKU inside one file (#47)", () => {
  const header = "URL handle,Title,Vendor,Status,Option1 name,Option1 value,SKU,Barcodes,Price";

  it("keeps the first occurrence and skips later duplicates with their row numbers", () => {
    const csv = `${header}
qa-dup-a,QA Dup A,QA Goods,active,Title,Default Title,QA-DUP,,10.00
qa-dup-b,QA Dup B,QA Goods,active,Title,Default Title,QA-DUP,,11.00
qa-other,QA Other,QA Goods,active,Title,Default Title,QA-OTHER,,5.00
qa-dup-c,QA Dup C,QA Goods,active,Title,Default Title,qa-dup,,12.00`;
    const result = parseShopifyCsv(csv);

    // First occurrence wins, untouched by the later rows (never merged).
    expect(result.items.map((i) => [i.sku, i.name, i.price, i.sourceRowNumber])).toEqual([
      ["QA-DUP", "QA Dup A", "10.00", 2],
      ["QA-OTHER", "QA Other", "5.00", 4],
    ]);
    const dups = result.skipped.filter((s) => s.reason === "duplicate_sku");
    expect(dups.map((d) => [d.rowNumber, d.sku, d.duplicateOfRow])).toEqual([
      [3, "QA-DUP", 2],
      [5, "qa-dup", 2],
    ]);
    expect(computeSummary(result).skippedByReason.duplicate_sku).toBe(2);
    expect(transformShopifyToPlaten(result).rows.map((r) => r.item_sku)).toEqual(["QA-DUP", "QA-OTHER"]);
  });

  it("treats two variants of one product with the same SKU as duplicates too", () => {
    const csv = `${header}
tee,Tee,V,active,Size,S,TEE-1,,10.00
tee,,,,,M,TEE-1,,10.00`;
    const result = parseShopifyCsv(csv);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].name).toBe("Tee - S");
    expect(result.skipped.map((s) => [s.rowNumber, s.reason, s.duplicateOfRow])).toEqual([[3, "duplicate_sku", 2]]);
  });
});

describe("Shopify skipped breakdown (#53)", () => {
  const header = "Handle,Title,Vendor,Option1 Value,Variant SKU,Variant Price,Status,Gift Card,Image Src";
  const csv = `${header}
ok,OK Product,V,Default Title,OK-1,5.00,active,false,
draft,Draft,V,Default Title,D-1,5.00,draft,false,
arch,Archived,V,Default Title,A-1,5.00,archived,false,
noprice,No Price,V,Default Title,NP-1,,active,false,
gift,Gift Card,V,Default Title,G-1,25.00,active,true,
ok,,,,,,,,https://example.com/img.png
dup,Dup,V,Default Title,OK-1,6.00,active,false,
,Headless,V,Default Title,H-1,5.00,active,false,
orphan,,,Blue,O-1,5.00,,false,
bad,Bad Price,V,Default Title,B-1,abc,active,false,`;

  it("lists every skip reason with row numbers, and the buckets add up to the total", () => {
    const result = parseShopifyCsv(csv);
    const preview = shopifySkipBreakdown(result, { includeInvalid: true });
    expect(preview.buckets.map((b) => [b.reason, b.rows])).toEqual([
      ["no_price", [5]],
      ["duplicate_sku", [8]],
      ["error", [11]],
      ["draft", [3]],
      ["archived", [4]],
      ["gift_card", [6]],
      ["image_only", [7]],
      ["no_handle", [9]],
      ["no_parent", [10]],
    ]);
    expect(preview.total).toBe(9);
    expect(preview.total).toBe(preview.buckets.reduce((s, b) => s + b.count, 0));
    // Every data row is either imported or in exactly one bucket.
    expect(result.items.length + preview.total).toBe(10);

    // The import result never counts "error" rows (the import is refused instead).
    const imported = shopifySkipBreakdown(result);
    expect(imported.buckets.map((b) => b.reason)).not.toContain("error");
    expect(imported.total).toBe(8);
    expect(imported.total).toBe(computeSummary(result).skippedCount);
  });
});

describe("Barcode / Barcodes headers (#52)", () => {
  it("uses 'Barcodes' when it is the only barcode column (current export)", () => {
    const csv = `URL handle,Title,Vendor,SKU,Barcodes,Price,Status
a,A,V,A-1,012345678905,8.00,active`;
    const result = parseShopifyCsv(csv);
    expect(result.items[0].upc).toBe("012345678905");
    expect(result.headerErrors).toEqual([]);
  });

  it("uses 'Barcode' when it is the only barcode column", () => {
    const csv = `URL handle,Title,Vendor,SKU,Barcode,Price,Status
a,A,V,A-1,012345678905,8.00,active`;
    const result = parseShopifyCsv(csv);
    expect(result.items[0].upc).toBe("012345678905");
    expect(result.headerErrors).toEqual([]);
  });

  it("refuses a file with both 'Barcode' and 'Barcodes', naming both columns", () => {
    const csv = `URL handle,Title,Vendor,SKU,Barcodes,Barcode,Price,Status
a,A,V,A-1,999999999993,012345678905,8.00,active`;
    const result = parseShopifyCsv(csv);
    expect(result.headerErrors).toEqual([
      'File has more than one barcode column ("Barcode", "Barcodes"). Keep one barcode column and upload again.',
    ]);
  });

  it("refuses 'Barcode' + 'Variant Barcode' too, matching case-insensitively and naming columns as written", () => {
    const { headerMap, headerErrors } = buildHeaderMap(["URL handle", "Variant Barcode", "BARCODE", "Price"]);
    expect(headerMap.get("barcode")).toBe("BARCODE");
    expect(headerErrors).toEqual([
      'File has more than one barcode column ("BARCODE", "Variant Barcode"). Keep one barcode column and upload again.',
    ]);
  });
});
