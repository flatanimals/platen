/**
 * Template Registry for Platen shelf tags
 *
 * Units: PDF points (72pt = 1 inch)
 * Sheet: Letter landscape (792pt x 612pt = 11" x 8.5")
 * Cell height: 90pt (1.25") standard across all templates
 */

export interface TemplateSize {
  widthIn: number;
  widthPt: number;
  heightIn: number;
  heightPt: number;
}

export interface SheetConfig {
  widthPt: number;
  heightPt: number;
  marginPt: number;
  orientation: "landscape" | "portrait";
}

export interface GridConfig {
  columns: number;
  rows: number;
  gapPt: number;
}

export interface ShelfTemplate {
  id: string;
  version: string;
  name: string;
  description: string;
  size: TemplateSize;
  sheet: SheetConfig;
  grid: GridConfig;
  tagsPerSheet: number;
}

const CELL_HEIGHT_PT = 90; // 1.25 inches
const LETTER_LANDSCAPE_WIDTH_PT = 792; // 11 inches
const LETTER_LANDSCAPE_HEIGHT_PT = 612; // 8.5 inches
const DEFAULT_MARGIN_PT = 36; // 0.5 inches
const DEFAULT_GAP_PT = 18; // 0.25 inches

function createTemplate(
  id: string,
  widthIn: number,
  name: string,
  description: string
): ShelfTemplate {
  const widthPt = widthIn * 72;
  const heightIn = 1.25;
  const heightPt = CELL_HEIGHT_PT;

  const usableWidth = LETTER_LANDSCAPE_WIDTH_PT - 2 * DEFAULT_MARGIN_PT;
  const usableHeight = LETTER_LANDSCAPE_HEIGHT_PT - 2 * DEFAULT_MARGIN_PT;

  const columns = Math.floor(
    (usableWidth + DEFAULT_GAP_PT) / (widthPt + DEFAULT_GAP_PT)
  );
  const rows = Math.floor(
    (usableHeight + DEFAULT_GAP_PT) / (heightPt + DEFAULT_GAP_PT)
  );

  return {
    id,
    version: "1.0.0",
    name,
    description,
    size: {
      widthIn,
      widthPt,
      heightIn,
      heightPt,
    },
    sheet: {
      widthPt: LETTER_LANDSCAPE_WIDTH_PT,
      heightPt: LETTER_LANDSCAPE_HEIGHT_PT,
      marginPt: DEFAULT_MARGIN_PT,
      orientation: "landscape",
    },
    grid: {
      columns,
      rows,
      gapPt: DEFAULT_GAP_PT,
    },
    tagsPerSheet: columns * rows,
  };
}

export const SHELF_TEMPLATES: Record<string, ShelfTemplate> = {
  "shelf-200": createTemplate(
    "shelf-200",
    2.0,
    "Shelf 2.0\"",
    "Compact 2-inch wide shelf tag for small items"
  ),
  "shelf-250": createTemplate(
    "shelf-250",
    2.5,
    "Shelf 2.5\"",
    "Medium-small 2.5-inch wide shelf tag"
  ),
  "shelf-300": createTemplate(
    "shelf-300",
    3.0,
    "Shelf 3.0\" (Default)",
    "Standard 3-inch wide shelf tag - TagCaddy default"
  ),
  "shelf-325": createTemplate(
    "shelf-325",
    3.25,
    "Shelf 3.25\"",
    "Wide 3.25-inch shelf tag for longer product names"
  ),
  "shelf-500": createTemplate(
    "shelf-500",
    5.0,
    "Shelf 5.0\"",
    "Extra-wide 5-inch shelf tag for large displays"
  ),
};

export const DEFAULT_TEMPLATE_ID = "shelf-300";

export function getTemplate(id: string): ShelfTemplate | undefined {
  return SHELF_TEMPLATES[id];
}

export function getDefaultTemplate(): ShelfTemplate {
  return SHELF_TEMPLATES[DEFAULT_TEMPLATE_ID];
}

export function getAllTemplates(): ShelfTemplate[] {
  return Object.values(SHELF_TEMPLATES);
}

export function getTemplateIds(): string[] {
  return Object.keys(SHELF_TEMPLATES);
}
