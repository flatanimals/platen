import { describe, expect, it } from "vitest";
import { generateThemedTagCellHTML, itemIdentityLine } from "./html";
import { getDefaultTemplate } from "./registry";
import { getAllThemes } from "./themes";
import { mapProjectItemToTagData } from "./tag-data";

const text = (html: string) =>
  html.replace(/<template[\s\S]*?<\/template>/g, "").replace(/<[^>]+>/g, " ").replace(/&middot;|&#183;/g, "·").replace(/\s+/g, " ");

const item = (name: string, pkg: string | null, brand = "Sierra Nevada", isDefault = false) =>
  mapProjectItemToTagData({
    itemId: name,
    quantity: "1",
    item: {
      name, sku: "SKU-1", skuGenerated: false, price: "10.99",
      package: pkg === null ? null : { name: pkg, isDefault, brand: { name: brand } },
    },
  });

describe("itemIdentityLine (#43)", () => {
  it("joins name and package", () => {
    expect(itemIdentityLine("Sierra Nevada", "Sierra Nevada Pale Ale", "6-Pack Bottles")).toBe("Pale Ale · 6-Pack Bottles");
  });
  it("never repeats the brand, even when the item name carries it", () => {
    expect(itemIdentityLine("Sierra Nevada", "Sierra Nevada Sierra Nevada Pale Ale", "6-Pack Bottles")).toBe("Pale Ale · 6-Pack Bottles");
    expect(itemIdentityLine("Minimal Co", "Minimal Co Minimal Co", "")).toBe("");
  });
  it("drops a Shopify option suffix already shown as the package", () => {
    expect(itemIdentityLine("Threads & Co", "Threads & Co Classic Cotton Tee - Small / White", "Small / White")).toBe("Classic Cotton Tee · Small / White");
  });
  it("shows just the name when there is no package", () => {
    expect(itemIdentityLine("Minimal Co", "Minimal Co Pour-Over Kettle", "")).toBe("Pour-Over Kettle");
  });
});

describe("every theme prints item name + package + price (#43)", () => {
  const template = getDefaultTemplate();
  for (const theme of getAllThemes()) {
    it(theme.id, () => {
      const a = text(generateThemedTagCellHTML(item("Pale Ale", "6-Pack Bottles"), template, theme.id));
      const b = text(generateThemedTagCellHTML(item("Torpedo Extra IPA", "6-Pack Bottles"), template, theme.id));
      expect(a).toContain("Pale Ale · 6-Pack Bottles");
      expect(b).toContain("Torpedo Extra IPA · 6-Pack Bottles");
      expect(a).toContain("10.99");
      expect(a.match(/Sierra Nevada/g)?.length ?? 0).toBeLessThanOrEqual(1);
    });
  }
  it("default package prints the name only", () => {
    const t = text(generateThemedTagCellHTML(item("Pour-Over Kettle", "Minimal Co", "Minimal Co", true), template, "standard-split"));
    expect(t).toContain("Pour-Over Kettle");
    expect(t.match(/Minimal Co/g)?.length).toBe(1);
  });
});
