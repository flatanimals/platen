import { describe, expect, it } from "vitest";
import { parseAndValidateRows, previewPlatenCsv } from "./platen-csv";

const HEADER = "brand_name,package_name,item_name,item_sku,item_price,item_upc";

describe("platen-csv (shared importer parser)", () => {
  it("normalizes mixed-case headers and prices", () => {
    const csv = `Brand Name,Item Name,ITEM_SKU,Item Price
Harbor Light,Marzen,HL-MAR-6,$11.25
`;
    const preview = previewPlatenCsv(csv);
    expect(preview.canImport).toBe(true);
    expect(preview.items).toEqual([
      expect.objectContaining({ sku: "HL-MAR-6", name: "Marzen", price: "11.25", brand: "Harbor Light" }),
    ]);
  });

  it("marks case-insensitive duplicate SKUs; first wins", () => {
    const csv = `${HEADER}
Twin,6pk,IPA,TL-1,13.99,400000100087
Twin,12pk,IPA2,tl-1,15.99,400000100094
`;
    const { rows } = parseAndValidateRows(csv);
    expect(rows[0].duplicateOfRow).toBeUndefined();
    expect(rows[1].duplicateOfRow).toBe(2);
    const preview = previewPlatenCsv(csv);
    expect(preview.items.map((i) => i.sku)).toEqual(["TL-1"]);
    expect(preview.summary.duplicateSkuRows).toEqual([3]);
  });

  it("ignores Was/Now extra columns without inventing SKUs", () => {
    const csv = `brand_name,item_name,item_sku,item_price,was_price,now_price
Copper,Session IPA,CS-1,8.99,10.99,8.99
`;
    const preview = previewPlatenCsv(csv);
    expect(preview.canImport).toBe(true);
    expect(preview.items).toHaveLength(1);
    expect(preview.items[0].price).toBe("8.99");
  });

  it("rejects blank and malformed prices", () => {
    const csv = `${HEADER}
A,6pk,Ale,A-1,,
A,6pk,Lager,A-2,abc,
A,6pk,Pils,A-3,-1.00,
`;
    const preview = previewPlatenCsv(csv);
    expect(preview.canImport).toBe(false);
    expect(preview.errors.every((e) => e.field === "item_price")).toBe(true);
    expect(preview.items).toHaveLength(0);
  });
});
