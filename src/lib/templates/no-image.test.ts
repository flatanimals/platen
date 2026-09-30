import { describe, expect, it } from "vitest";
import { generateThemedTagCellHTML } from "./html";
import { getDefaultTemplate } from "./registry";
import { getAllThemes } from "./themes";

const base = { name: "Lager 12pk", brand: "Test Brew", package: "12pk 12oz", price: "14.99", sku: "SKU-1", quantity: 1 };
const text = (html: string) =>
  html.replace(/<template[\s\S]*?<\/template>/g, "").replace(/<[^>]+>/g, " ");

describe("tag truth: no image placeholder on the tag (#58)", () => {
  const template = getDefaultTemplate();
  for (const theme of getAllThemes()) {
    it(`${theme.id} prints no placeholder text without an image`, () => {
      const html = generateThemedTagCellHTML({ ...base, imageUrl: null } as never, template, theme.id);
      expect(html).not.toMatch(/No (product )?image/);
      expect(text(html)).toContain("Test Brew");
    });
    it(`${theme.id} broken-image fallback carries no placeholder text`, () => {
      const html = generateThemedTagCellHTML({ ...base, imageUrl: "https://example.invalid/x.png" } as never, template, theme.id);
      expect(html).not.toMatch(/No (product )?image/);
    });
  }
});
