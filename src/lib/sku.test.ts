import { describe, expect, it } from "vitest";
import { visibleSku } from "./sku";

describe("visibleSku (#50)", () => {
  it("hides a generated key", () => {
    expect(visibleSku({ sku: "NO-SKU-NO-BARCODE-DEFAULT", skuGenerated: true })).toBe("");
  });
  it("shows a real SKU", () => {
    expect(visibleSku({ sku: "SN-PA-6", skuGenerated: false })).toBe("SN-PA-6");
    expect(visibleSku({ sku: "SN-PA-6" })).toBe("SN-PA-6");
  });
});
