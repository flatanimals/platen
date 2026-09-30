/**
 * HTML/CSS templates for shelf tags
 *
 * These templates are used for both in-browser preview and PDF generation
 * to ensure visual fidelity between preview and print.
 *
 * Key specs:
 * - Gap between cells: 0 (edge-to-edge)
 * - Price color: foreground from theme (default #000 black ink)
 * - Price font size: 30-36pt range (brand spec)
 * - Always show: Brand, Package, Price
 */

import type { ShelfTemplate } from "./registry";
import type {
  ThemeId,
  TagTheme,
  TagColorTokens,
} from "./themes";
import {
  getTheme,
  getDefaultTheme,
  mergeColors,
  DEFAULT_THEME_ID,
} from "./themes";

export interface TagData {
  name: string;
  sku: string;
  price: string;
  description?: string | null;
  quantity?: number;
  brand?: string;
  package?: string;
  imageUrl?: string | null;
  imageFit?: "cover" | "contain";
  colors?: Partial<TagColorTokens>;
  themeId?: ThemeId;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function formatPrice(price: string): string {
  const num = parseFloat(price);
  if (isNaN(num)) return price;
  return `$${num.toFixed(2)}`;
}

function extractBrandAndPackage(
  tag: TagData
): { brand: string; packageName: string; productName: string } {
  if (tag.brand) {
    return {
      brand: tag.brand,
      packageName: tag.package || tag.description || "",
      productName: tag.name,
    };
  }
  const nameParts = tag.name.split(" ");
  if (nameParts.length > 1) {
    return {
      brand: nameParts[0],
      packageName: tag.package || tag.description || "",
      productName: nameParts.slice(1).join(" "),
    };
  }
  return {
    brand: tag.name,
    packageName: tag.package || tag.description || "",
    productName: "",
  };
}

/**
 * The item identity line every theme prints under the brand (#43):
 * "Pale Ale · 6-Pack Bottles". Tag truth is name + package + price.
 * Never prints the same words twice: drops a leading brand the mapper
 * prefixed (or the item name already carried), a trailing package the
 * Shopify importer appends ("Tee - Small / White"), and a name that only
 * repeats the brand or package.
 */
export function itemIdentityLine(brand: string, productName: string, packageName: string): string {
  let name = productName.trim();
  const b = brand.trim();
  const pkg = packageName.trim();
  const lower = (x: string) => x.toLowerCase();
  while (b && lower(name).startsWith(lower(b) + " ")) {
    name = name.slice(b.length).trim();
  }
  if (pkg) {
    for (const sep of [" - ", " "]) {
      if (lower(name).endsWith(lower(sep + pkg))) {
        name = name.slice(0, name.length - (sep + pkg).length).trim();
        break;
      }
    }
  }
  if (lower(name) === lower(b) || lower(name) === lower(pkg)) name = "";
  return [name, pkg].filter(Boolean).join(" · ");
}

interface ThemeRenderContext {
  tag: TagData;
  template: ShelfTemplate;
  theme: TagTheme;
  colors: TagColorTokens;
  brand: string;
  packageName: string;
  productName: string;
  itemLine: string;
  priceFontSize: string;
  nameFontSize: string;
}

function getCtx(
  tag: TagData,
  template: ShelfTemplate,
  themeId?: ThemeId
): ThemeRenderContext {
  const theme = getTheme(themeId ?? tag.themeId ?? DEFAULT_THEME_ID) ?? getDefaultTheme();
  const colors = mergeColors(theme.defaultColors, tag.colors);
  const { brand, packageName, productName } = extractBrandAndPackage(tag);
  const { size } = template;

  const priceFontSize =
    size.widthPt >= 360
      ? "36pt"
      : size.widthPt >= 216
      ? "32pt"
      : size.widthPt >= 180
      ? "30pt"
      : "28pt";

  const nameFontSize =
    size.widthPt >= 216
      ? "10pt"
      : size.widthPt >= 180
      ? "9pt"
      : "8pt";

  return {
    tag,
    template,
    theme,
    colors,
    brand,
    packageName,
    productName,
    itemLine: itemIdentityLine(brand, productName, packageName),
    priceFontSize,
    nameFontSize,
  };
}

function wrapCell(
  content: string,
  ctx: ThemeRenderContext,
  extraStyles: string = ""
): string {
  const { template, colors } = ctx;
  const { size } = template;

  return `
    <div class="tag-cell" style="
      width: ${size.widthPt}pt;
      height: ${size.heightPt}pt;
      border: 1px solid #333;
      padding: 4pt 6pt;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      background: ${colors.background};
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      overflow: hidden;
      ${extraStyles}
    ">
      ${content}
    </div>
  `;
}

function renderStandardSplit(ctx: ThemeRenderContext): string {
  const { tag, colors, brand, itemLine, priceFontSize, nameFontSize } = ctx;

  const skuSection = tag.sku ? `
    <div class="tag-header" style="
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 2pt;
    ">
      <span class="tag-sku" style="
        font-size: 6pt;
        color: #666;
        font-family: monospace;
      ">${escapeHtml(tag.sku)}</span>
    </div>` : "";

  const content = `
    ${skuSection}
    <div class="tag-brand" style="
      font-size: ${nameFontSize};
      font-weight: bold;
      color: ${colors.foreground};
      line-height: 1.2;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    ">${escapeHtml(brand)}</div>
    ${itemLine ? `<div class="tag-package" style="
      font-size: 7pt;
      color: ${colors.foreground};
      opacity: 0.8;
      line-height: 1.2;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-grow: 1;
    ">${escapeHtml(itemLine)}</div>` : `<div style="flex-grow: 1;"></div>`}
    <div class="tag-price" style="
      font-size: ${priceFontSize};
      font-weight: bold;
      color: ${colors.foreground};
      text-align: right;
      line-height: 1;
    ">${formatPrice(tag.price)}</div>
  `;

  return wrapCell(content, ctx);
}

function renderPriceHero(ctx: ThemeRenderContext): string {
  const { tag, template, colors, brand, itemLine } = ctx;
  const { size } = template;

  const heroSize =
    size.widthPt >= 360
      ? "42pt"
      : size.widthPt >= 216
      ? "38pt"
      : "34pt";

  const skuSection = tag.sku ? `
    <div style="
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 1pt;
    ">
      <span style="
        font-size: 6pt;
        color: #666;
        font-family: monospace;
      ">${escapeHtml(tag.sku)}</span>
    </div>` : "";

  const content = `
    ${skuSection}
    <div style="
      font-size: 8pt;
      font-weight: 600;
      color: ${colors.foreground};
      line-height: 1.1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    ">${escapeHtml(brand)}</div>
    <div style="
      font-size: 6pt;
      color: ${colors.foreground};
      opacity: 0.7;
      line-height: 1.1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    ">${escapeHtml(itemLine)}</div>
    <div style="flex-grow: 1;"></div>
    <div style="
      font-size: ${heroSize};
      font-weight: 900;
      color: ${colors.foreground};
      text-align: center;
      line-height: 1;
      letter-spacing: -1pt;
    ">${formatPrice(tag.price)}</div>
  `;

  return wrapCell(content, ctx);
}

/**
 * Wraps an image block so the PDF renderer can swap it for the exact markup the
 * tag uses when it has no imageUrl, if the image fails to load or times out
 * (images never gate printing). The fallback sits in an inert <template>.
 */
function imageWithFallback(imageHtml: string, fallbackHtml: string): string {
  return `<div data-image-slot style="display: contents;">${imageHtml}<template data-image-fallback>${fallbackHtml}</template></div>`;
}

function renderImageStrip(ctx: ThemeRenderContext): string {
  const { tag, template, colors, brand, itemLine, priceFontSize } = ctx;
  const { size } = template;

  const imageWidth = Math.min(size.widthPt * 0.3, 80);
  const hasImage = !!tag.imageUrl;

  // Tag truth (#58): no placeholder on the tag. With no image the slot
  // collapses and the text takes the space; a broken image does the same.
  const imagePlaceholder = "";

  const imageSection = hasImage
    ? imageWithFallback(`<div style="
        width: ${imageWidth}pt;
        height: ${size.heightPt - 10}pt;
        flex-shrink: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      ">
        <img src="${escapeHtml(tag.imageUrl!)}" style="
          max-width: 100%;
          max-height: 100%;
          object-fit: ${tag.imageFit || "contain"};
        " onerror="this.style.display='none'" />
      </div>`, imagePlaceholder)
    : imagePlaceholder;

  const content = `
    <div style="
      display: flex;
      gap: 6pt;
      height: 100%;
    ">
      ${imageSection}
      <div style="
        flex: 1;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      ">
        ${tag.sku ? `<div style="
          font-size: 6pt;
          color: #666;
          font-family: monospace;
          margin-bottom: 1pt;
        ">${escapeHtml(tag.sku)}</div>` : ""}
        <div style="
          font-size: 9pt;
          font-weight: bold;
          color: ${colors.foreground};
          line-height: 1.1;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        ">${escapeHtml(brand)}</div>
        <div style="
          font-size: 6pt;
          color: ${colors.foreground};
          opacity: 0.7;
          line-height: 1.1;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          flex-grow: 1;
        ">${escapeHtml(itemLine)}</div>
        <div style="
          font-size: ${priceFontSize};
          font-weight: bold;
          color: ${colors.foreground};
          text-align: right;
          line-height: 1;
        ">${formatPrice(tag.price)}</div>
      </div>
    </div>
  `;

  return wrapCell(content, ctx);
}

function renderPromoFlood(ctx: ThemeRenderContext): string {
  const { tag, colors, brand, itemLine, priceFontSize, nameFontSize } = ctx;

  const content = `
    <div style="
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 2pt;
    ">
      ${tag.sku ? `<span style="
        font-size: 6pt;
        color: ${colors.foreground};
        opacity: 0.6;
        font-family: monospace;
      ">${escapeHtml(tag.sku)}</span>` : "<span></span>"}
      <span style="
        font-size: 6pt;
        font-weight: bold;
        color: ${colors.accent};
        background: ${colors.foreground};
        padding: 1pt 3pt;
        border-radius: 2pt;
      ">SALE</span>
    </div>
    <div style="
      font-size: ${nameFontSize};
      font-weight: bold;
      color: ${colors.foreground};
      line-height: 1.2;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    ">${escapeHtml(brand)}</div>
    <div style="
      font-size: 7pt;
      color: ${colors.foreground};
      opacity: 0.8;
      line-height: 1.2;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-grow: 1;
    ">${escapeHtml(itemLine)}</div>
    <div style="
      font-size: ${priceFontSize};
      font-weight: 900;
      color: ${colors.accent};
      text-align: right;
      line-height: 1;
    ">${formatPrice(tag.price)}</div>
  `;

  return wrapCell(content, ctx);
}

function renderBrandForward(ctx: ThemeRenderContext): string {
  const { tag, template, colors, brand, itemLine, priceFontSize } = ctx;
  const { size } = template;

  const brandSize =
    size.widthPt >= 216
      ? "14pt"
      : size.widthPt >= 180
      ? "12pt"
      : "11pt";

  const skuSection = tag.sku ? `
    <div style="
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 1pt;
    ">
      <span style="
        font-size: 6pt;
        color: #666;
        font-family: monospace;
      ">${escapeHtml(tag.sku)}</span>
    </div>` : "";

  const content = `
    ${skuSection}
    <div style="
      font-size: ${brandSize};
      font-weight: 800;
      color: ${colors.foreground};
      line-height: 1.1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      text-transform: uppercase;
      letter-spacing: 0.5pt;
    ">${escapeHtml(brand)}</div>
    <div style="
      font-size: 7pt;
      color: ${colors.foreground};
      opacity: 0.7;
      line-height: 1.2;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-grow: 1;
    ">${escapeHtml(itemLine)}</div>
    <div style="
      font-size: ${priceFontSize};
      font-weight: bold;
      color: ${colors.foreground};
      text-align: right;
      line-height: 1;
    ">${formatPrice(tag.price)}</div>
  `;

  return wrapCell(content, ctx);
}

function renderStackRail(ctx: ThemeRenderContext): string {
  const { tag, colors, brand, itemLine, priceFontSize, nameFontSize } = ctx;

  const content = `
    <div style="
      display: flex;
      height: 100%;
    ">
      <div style="
        width: 4pt;
        background: ${colors.accent};
        flex-shrink: 0;
        margin-right: 6pt;
      "></div>
      <div style="
        flex: 1;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      ">
        ${tag.sku ? `<div style="
          font-size: 6pt;
          color: #666;
          font-family: monospace;
          margin-bottom: 2pt;
        ">${escapeHtml(tag.sku)}</div>` : ""}
        <div style="
          font-size: ${nameFontSize};
          font-weight: bold;
          color: ${colors.foreground};
          line-height: 1.2;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        ">${escapeHtml(brand)}</div>
        <div style="
          font-size: 7pt;
          color: ${colors.foreground};
          opacity: 0.7;
          line-height: 1.2;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          flex-grow: 1;
        ">${escapeHtml(itemLine)}</div>
        <div style="
          font-size: ${priceFontSize};
          font-weight: bold;
          color: ${colors.foreground};
          text-align: right;
          line-height: 1;
        ">${formatPrice(tag.price)}</div>
      </div>
    </div>
  `;

  return wrapCell(content, ctx, "padding-left: 0;");
}

function renderPackCount(ctx: ThemeRenderContext): string {
  const { tag, colors, brand, packageName, itemLine, priceFontSize } = ctx;

  const packMatch = packageName?.match(/(\d+)[-\s]?(?:pack|pk|ct)/i);
  const packCount = packMatch ? packMatch[1] : null;

  const content = `
    <div style="
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 1pt;
    ">
      ${tag.sku ? `<span style="
        font-size: 6pt;
        color: #666;
        font-family: monospace;
      ">${escapeHtml(tag.sku)}</span>` : "<span></span>"}
      ${packCount ? `<span style="
        font-size: 8pt;
        font-weight: bold;
        color: #fff;
        background: ${colors.accent};
        padding: 1pt 4pt;
        border-radius: 2pt;
        line-height: 1.2;
      ">${packCount}PK</span>` : ""}
    </div>
    <div style="
      font-size: 9pt;
      font-weight: bold;
      color: ${colors.foreground};
      line-height: 1.1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    ">${escapeHtml(brand)}</div>
    <div style="
      font-size: 6pt;
      color: ${colors.foreground};
      opacity: 0.7;
      line-height: 1.1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-grow: 1;
    ">${escapeHtml(itemLine)}</div>
    <div style="
      font-size: ${priceFontSize};
      font-weight: bold;
      color: ${colors.foreground};
      text-align: right;
      line-height: 1;
    ">${formatPrice(tag.price)}</div>
  `;

  return wrapCell(content, ctx);
}

function renderCoolerEdge(ctx: ThemeRenderContext): string {
  const { tag, colors, brand, itemLine, priceFontSize, nameFontSize } = ctx;

  const content = `
    <div style="
      display: flex;
      height: 100%;
    ">
      <div style="
        flex: 1;
        display: flex;
        flex-direction: column;
        overflow: hidden;
      ">
        ${tag.sku ? `<div style="
          font-size: 6pt;
          color: #666;
          font-family: monospace;
          margin-bottom: 2pt;
        ">${escapeHtml(tag.sku)}</div>` : ""}
        <div style="
          font-size: ${nameFontSize};
          font-weight: bold;
          color: ${colors.foreground};
          line-height: 1.2;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        ">${escapeHtml(brand)}</div>
        <div style="
          font-size: 7pt;
          color: ${colors.foreground};
          opacity: 0.7;
          line-height: 1.2;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          flex-grow: 1;
        ">${escapeHtml(itemLine)}</div>
        <div style="
          font-size: ${priceFontSize};
          font-weight: bold;
          color: ${colors.foreground};
          text-align: right;
          line-height: 1;
        ">${formatPrice(tag.price)}</div>
      </div>
      <div style="
        width: 6pt;
        background: ${colors.accent};
        flex-shrink: 0;
        margin-left: 6pt;
      "></div>
    </div>
  `;

  return wrapCell(content, ctx, "padding-right: 0;");
}

function renderDualBand(ctx: ThemeRenderContext): string {
  const { tag, colors, brand, itemLine, priceFontSize } = ctx;

  const content = `
    <div style="
      height: 100%;
      display: flex;
      flex-direction: column;
    ">
      <div style="
        background: ${colors.accent};
        color: #fff;
        padding: 2pt 4pt;
        margin: -4pt -6pt 0 -6pt;
        display: flex;
        justify-content: space-between;
        align-items: center;
      ">
        <span style="
          font-size: 8pt;
          font-weight: bold;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        ">${escapeHtml(brand)}</span>
        ${tag.sku ? `<span style="
          font-size: 6pt;
          font-family: monospace;
          opacity: 0.8;
        ">${escapeHtml(tag.sku)}</span>` : ""}
      </div>
      <div style="
        flex: 1;
        display: flex;
        flex-direction: column;
        justify-content: center;
        padding-top: 2pt;
      ">
        <div style="
          font-size: 7pt;
          color: ${colors.foreground};
          opacity: 0.7;
          line-height: 1.2;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        ">${escapeHtml(itemLine)}</div>
      </div>
      <div style="
        background: ${colors.foreground};
        color: ${colors.background};
        padding: 3pt 4pt;
        margin: 0 -6pt -4pt -6pt;
        text-align: center;
      ">
        <span style="
          font-size: ${priceFontSize};
          font-weight: 900;
          line-height: 1;
        ">${formatPrice(tag.price)}</span>
      </div>
    </div>
  `;

  return wrapCell(content, ctx);
}

function renderPhotoPlate(ctx: ThemeRenderContext): string {
  const { tag, template, colors, brand, itemLine, priceFontSize } = ctx;
  const { size } = template;

  const hasImage = !!tag.imageUrl;
  const imageHeight = size.heightPt * 0.45;

  // Tag truth (#58): no placeholder on the tag. With no image the slot
  // collapses and the text takes the space; a broken image does the same.
  const imagePlaceholder = "";

  const imageSection = hasImage
    ? imageWithFallback(`<div style="
        height: ${imageHeight}pt;
        margin: -4pt -6pt 4pt -6pt;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        background: #f9fafb;
      ">
        <img src="${escapeHtml(tag.imageUrl!)}" style="
          max-width: 100%;
          max-height: 100%;
          object-fit: ${tag.imageFit || "contain"};
        " onerror="this.style.display='none'" />
      </div>`, imagePlaceholder)
    : imagePlaceholder;

  const content = `
    ${imageSection}
    <div style="
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
    ">
      <div style="
        flex: 1;
        overflow: hidden;
      ">
        <div style="
          font-size: 8pt;
          font-weight: bold;
          color: ${colors.foreground};
          line-height: 1.1;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        ">${escapeHtml(brand)}</div>
        <div style="
          font-size: 6pt;
          color: ${colors.foreground};
          opacity: 0.7;
          line-height: 1.1;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        ">${escapeHtml(itemLine)}</div>
      </div>
      <div style="
        font-size: ${priceFontSize};
        font-weight: bold;
        color: ${colors.foreground};
        line-height: 1;
        margin-left: 4pt;
      ">${formatPrice(tag.price)}</div>
    </div>
    ${tag.sku ? `<div style="
      font-size: 5pt;
      color: #999;
      font-family: monospace;
      text-align: right;
      margin-top: auto;
    ">${escapeHtml(tag.sku)}</div>` : ""}
  `;

  return wrapCell(content, ctx);
}

export function generateThemedTagCellHTML(
  tag: TagData,
  template: ShelfTemplate,
  themeId?: ThemeId
): string {
  const ctx = getCtx(tag, template, themeId);

  switch (ctx.theme.layout) {
    case "split":
      return renderStandardSplit(ctx);
    case "price-hero":
      return renderPriceHero(ctx);
    case "image-strip":
      return renderImageStrip(ctx);
    case "promo":
      return renderPromoFlood(ctx);
    case "brand":
      return renderBrandForward(ctx);
    case "stack":
      return renderStackRail(ctx);
    case "pack":
      return renderPackCount(ctx);
    case "edge":
      return renderCoolerEdge(ctx);
    case "dual-band":
      return renderDualBand(ctx);
    case "photo":
      return renderPhotoPlate(ctx);
    default:
      return renderStandardSplit(ctx);
  }
}

export function generateTagCellHTML(tag: TagData, template: ShelfTemplate): string {
  return generateThemedTagCellHTML(tag, template, DEFAULT_THEME_ID);
}

export function expandTagsByQuantity(tags: TagData[]): TagData[] {
  const expanded: TagData[] = [];
  for (const tag of tags) {
    const qty = tag.quantity ?? 1;
    for (let i = 0; i < qty; i++) {
      expanded.push({ ...tag, quantity: 1 });
    }
  }
  return expanded;
}

export function generateSheetHTML(
  tags: TagData[],
  template: ShelfTemplate,
  projectName: string,
  options: {
    showGrid?: boolean;
    pageNumber?: number;
    totalPages?: number;
    themeId?: ThemeId;
  } = {}
): string {
  const { sheet, grid, size } = template;
  const { showGrid = false, pageNumber, totalPages, themeId } = options;
  const { margins } = sheet;

  const tagCells = tags
    .map((tag) => generateThemedTagCellHTML(tag, template, themeId))
    .join("");

  const gridStyle = showGrid
    ? `
      background-image:
        linear-gradient(to right, #e5e7eb 1px, transparent 1px),
        linear-gradient(to bottom, #e5e7eb 1px, transparent 1px);
      background-size: ${size.widthPt}pt ${size.heightPt}pt;
      background-position: ${margins.leftPt}pt ${margins.topPt}pt;
    `
    : "";

  const theme = getTheme(themeId ?? DEFAULT_THEME_ID) ?? getDefaultTheme();

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(projectName)} - Shelf Tags</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    @page {
      size: ${sheet.widthPt}pt ${sheet.heightPt}pt;
      margin: 0;
    }

    html, body {
      width: ${sheet.widthPt}pt;
      height: ${sheet.heightPt}pt;
    }

    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: #fff;
      ${gridStyle}
    }

    .sheet {
      width: ${sheet.widthPt}pt;
      height: ${sheet.heightPt}pt;
      padding-top: ${margins.topPt}pt;
      padding-bottom: ${margins.bottomPt}pt;
      padding-left: ${margins.leftPt}pt;
      padding-right: ${margins.rightPt}pt;
      box-sizing: border-box;
      position: relative;
    }

    .tags-grid {
      display: grid;
      grid-template-columns: repeat(${grid.columns}, ${size.widthPt}pt);
      grid-template-rows: repeat(${grid.rows}, ${size.heightPt}pt);
      gap: 0;
      justify-content: start;
      align-content: start;
    }

    .page-info {
      position: absolute;
      bottom: 12pt;
      right: ${margins.rightPt}pt;
      font-size: 8pt;
      color: #999;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="tags-grid">
      ${tagCells}
    </div>
    ${pageNumber !== undefined ? `
    <div class="page-info">
      Page ${pageNumber}${totalPages ? ` of ${totalPages}` : ""} · ${escapeHtml(template.name)} · ${escapeHtml(theme.name)}
    </div>
    ` : ""}
  </div>
</body>
</html>
`;
}

export function generateMultiPageHTML(
  tags: TagData[],
  template: ShelfTemplate,
  projectName: string,
  options: { showGrid?: boolean; themeId?: ThemeId } = {}
): string {
  const { tagsPerSheet } = template;
  const { themeId } = options;
  const totalPages = Math.ceil(tags.length / tagsPerSheet);
  const pages: string[] = [];

  for (let i = 0; i < totalPages; i++) {
    const pageTags = tags.slice(i * tagsPerSheet, (i + 1) * tagsPerSheet);
    pages.push(
      generateSheetHTML(pageTags, template, projectName, {
        ...options,
        pageNumber: i + 1,
        totalPages,
        themeId,
      })
    );
  }

  if (pages.length === 1) {
    return pages[0];
  }

  const theme = getTheme(themeId ?? DEFAULT_THEME_ID) ?? getDefaultTheme();

  return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${escapeHtml(projectName)} - Shelf Tags (${escapeHtml(theme.name)})</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }

    @page {
      size: ${template.sheet.widthPt}pt ${template.sheet.heightPt}pt;
      margin: 0;
    }

    .page {
      width: ${template.sheet.widthPt}pt;
      height: ${template.sheet.heightPt}pt;
      page-break-after: always;
      page-break-inside: avoid;
    }

    .page:last-child {
      page-break-after: avoid;
    }
  </style>
</head>
<body>
  ${pages
    .map(
      (pageHtml, idx) => `
    <div class="page" data-page="${idx + 1}">
      ${pageHtml
        .replace(/<!DOCTYPE html>[\s\S]*?<body>/, "")
        .replace(/<\/body>[\s\S]*?<\/html>/, "")}
    </div>
  `
    )
    .join("")}
</body>
</html>
`;
}
