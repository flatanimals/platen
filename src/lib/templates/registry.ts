/**
 * Template Registry for Platen shelf tags
 *
 * Units: PDF points (72pt = 1 inch)
 * Sheet: Letter landscape (792pt x 612pt = 11" x 8.5")
 * Cell height: 90pt (1.25") standard across all templates
 * Gap between cells: 0 (tags are edge-to-edge)
 *
 * Margins are per-template to achieve the correct N-up count.
 */

export interface TemplateSize {
  widthIn: number;
  widthPt: number;
  heightIn: number;
  heightPt: number;
}

export interface SheetMargins {
  topPt: number;
  bottomPt: number;
  leftPt: number;
  rightPt: number;
}

export interface SheetConfig {
  widthPt: number;
  heightPt: number;
  margins: SheetMargins;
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

interface TemplateSpec {
  id: string;
  widthIn: number;
  name: string;
  description: string;
  marginLeftPt: number;
  marginRightPt: number;
  marginTopPt: number;
  marginBottomPt: number;
  columns: number;
  rows: number;
}

function createTemplate(spec: TemplateSpec): ShelfTemplate {
  const widthPt = spec.widthIn * 72;
  const heightIn = 1.25;
  const heightPt = CELL_HEIGHT_PT;

  return {
    id: spec.id,
    version: "1.1.0",
    name: spec.name,
    description: spec.description,
    size: {
      widthIn: spec.widthIn,
      widthPt,
      heightIn,
      heightPt,
    },
    sheet: {
      widthPt: LETTER_LANDSCAPE_WIDTH_PT,
      heightPt: LETTER_LANDSCAPE_HEIGHT_PT,
      margins: {
        topPt: spec.marginTopPt,
        bottomPt: spec.marginBottomPt,
        leftPt: spec.marginLeftPt,
        rightPt: spec.marginRightPt,
      },
      orientation: "landscape",
    },
    grid: {
      columns: spec.columns,
      rows: spec.rows,
      gapPt: 0,
    },
    tagsPerSheet: spec.columns * spec.rows,
  };
}

export const SHELF_TEMPLATES: Record<string, ShelfTemplate> = {
  "shelf-200": createTemplate({
    id: "shelf-200",
    widthIn: 2.0,
    name: "Shelf 2.0\"",
    description: "Compact 2-inch wide shelf tag for small items",
    marginLeftPt: 36,
    marginRightPt: 36,
    marginTopPt: 36,
    marginBottomPt: 36,
    columns: 5,
    rows: 6,
  }),
  "shelf-250": createTemplate({
    id: "shelf-250",
    widthIn: 2.5,
    name: "Shelf 2.5\"",
    description: "Medium-small 2.5-inch wide shelf tag",
    marginLeftPt: 36,
    marginRightPt: 36,
    marginTopPt: 36,
    marginBottomPt: 36,
    columns: 4,
    rows: 6,
  }),
  "shelf-300": createTemplate({
    id: "shelf-300",
    widthIn: 3.0,
    name: "Shelf 3.0\" (Default)",
    description: "Standard 3-inch wide shelf tag - Platen default, 18-up",
    marginLeftPt: 72,
    marginRightPt: 72,
    marginTopPt: 36,
    marginBottomPt: 36,
    columns: 3,
    rows: 6,
  }),
  "shelf-325": createTemplate({
    id: "shelf-325",
    widthIn: 3.25,
    name: "Shelf 3.25\"",
    description: "Wide 3.25-inch shelf tag for longer product names",
    marginLeftPt: 45,
    marginRightPt: 45,
    marginTopPt: 36,
    marginBottomPt: 36,
    columns: 3,
    rows: 6,
  }),
  "shelf-500": createTemplate({
    id: "shelf-500",
    widthIn: 5.0,
    name: "Shelf 5.0\"",
    description: "Extra-wide 5-inch shelf tag for large displays",
    marginLeftPt: 36,
    marginRightPt: 36,
    marginTopPt: 36,
    marginBottomPt: 36,
    columns: 2,
    rows: 6,
  }),
};

export const DEFAULT_TEMPLATE_ID = "shelf-300";

export function getTemplate(id: string): ShelfTemplate | undefined {
  // Own keys only: "__proto__", "constructor", "toString" are not templates.
  return Object.prototype.hasOwnProperty.call(SHELF_TEMPLATES, id) ? SHELF_TEMPLATES[id] : undefined;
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
