/**
 * HTML/CSS templates for shelf tags
 *
 * These templates are used for both in-browser preview and PDF generation
 * to ensure visual fidelity between preview and print.
 */

import type { ShelfTemplate } from "./registry";

export interface TagData {
  name: string;
  sku: string;
  price: string;
  description?: string | null;
  quantity?: number;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

export function generateTagCellHTML(tag: TagData, template: ShelfTemplate): string {
  const { size } = template;

  return `
    <div class="tag-cell" style="
      width: ${size.widthPt}pt;
      height: ${size.heightPt}pt;
      border: 1px solid #333;
      border-radius: 4pt;
      padding: 4pt 6pt;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      background: #fff;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      overflow: hidden;
    ">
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
        ${tag.quantity && tag.quantity > 1 ? `<span class="tag-qty" style="
          font-size: 6pt;
          color: #666;
        ">×${tag.quantity}</span>` : ""}
      </div>
      <div class="tag-name" style="
        font-size: ${size.widthPt >= 216 ? "10pt" : size.widthPt >= 180 ? "9pt" : "8pt"};
        font-weight: bold;
        color: #000;
        line-height: 1.2;
        flex-grow: 1;
        overflow: hidden;
        text-overflow: ellipsis;
      ">${escapeHtml(tag.name)}</div>
      ${tag.description ? `<div class="tag-description" style="
        font-size: 6pt;
        color: #444;
        line-height: 1.2;
        margin-bottom: 2pt;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      ">${escapeHtml(tag.description)}</div>` : ""}
      <div class="tag-price" style="
        font-size: ${size.widthPt >= 216 ? "16pt" : size.widthPt >= 180 ? "14pt" : "12pt"};
        font-weight: bold;
        color: #c00;
        text-align: right;
        line-height: 1;
      ">$${parseFloat(tag.price).toFixed(2)}</div>
    </div>
  `;
}

export function generateSheetHTML(
  tags: TagData[],
  template: ShelfTemplate,
  projectName: string,
  options: { showGrid?: boolean; pageNumber?: number; totalPages?: number } = {}
): string {
  const { sheet, grid, size } = template;
  const { showGrid = false, pageNumber, totalPages } = options;

  const tagCells = tags
    .map((tag) => generateTagCellHTML(tag, template))
    .join("");

  const gridStyle = showGrid
    ? `
      background-image:
        linear-gradient(to right, #e5e7eb 1px, transparent 1px),
        linear-gradient(to bottom, #e5e7eb 1px, transparent 1px);
      background-size: ${size.widthPt + grid.gapPt}pt ${size.heightPt + grid.gapPt}pt;
      background-position: ${sheet.marginPt}pt ${sheet.marginPt}pt;
    `
    : "";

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
      padding: ${sheet.marginPt}pt;
      box-sizing: border-box;
      position: relative;
    }

    .tags-grid {
      display: grid;
      grid-template-columns: repeat(${grid.columns}, ${size.widthPt}pt);
      grid-template-rows: repeat(${grid.rows}, ${size.heightPt}pt);
      gap: ${grid.gapPt}pt;
      justify-content: start;
      align-content: start;
    }

    .page-info {
      position: absolute;
      bottom: 12pt;
      right: ${sheet.marginPt}pt;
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
      Page ${pageNumber}${totalPages ? ` of ${totalPages}` : ""} · ${escapeHtml(template.name)}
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
  options: { showGrid?: boolean } = {}
): string {
  const { tagsPerSheet } = template;
  const totalPages = Math.ceil(tags.length / tagsPerSheet);
  const pages: string[] = [];

  for (let i = 0; i < totalPages; i++) {
    const pageTags = tags.slice(i * tagsPerSheet, (i + 1) * tagsPerSheet);
    pages.push(
      generateSheetHTML(pageTags, template, projectName, {
        ...options,
        pageNumber: i + 1,
        totalPages,
      })
    );
  }

  if (pages.length === 1) {
    return pages[0];
  }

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
