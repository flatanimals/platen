# Platen Template Measurements

This document defines the physical specifications for Platen shelf tag templates.

## Units

- **PDF points (pt)**: 72 points = 1 inch
- All templates use PDF points as the base unit for consistency between preview and print

## Sheet Configuration

All templates use **Letter Landscape** paper:

| Property | Value (inches) | Value (points) |
|----------|---------------|----------------|
| Width    | 11"           | 792pt          |
| Height   | 8.5"          | 612pt          |

## Key Layout Rules

- **Gap between cells**: 0 (edge-to-edge)
- **Vertical margins**: 36pt (0.5") top and bottom for all templates
- **Horizontal margins**: Per-template to achieve correct N-up count
- **Cell height**: 90pt (1.25") for all templates

## Tag Cell Height

All templates share a standard cell height:

| Property | Value (inches) | Value (points) |
|----------|---------------|----------------|
| Height   | 1.25"         | 90pt           |

## Template Registry

### shelf-200 (2.0" width)

| Property       | Value        |
|----------------|--------------|
| Width          | 2.0" (144pt) |
| Height         | 1.25" (90pt) |
| Margins (L/R)  | 36pt / 36pt  |
| Margins (T/B)  | 36pt / 36pt  |
| Columns        | 5            |
| Rows           | 6            |
| **Tags/Sheet** | **30**       |

Use case: Compact tags for small items, tight shelf spacing.

### shelf-250 (2.5" width)

| Property       | Value        |
|----------------|--------------|
| Width          | 2.5" (180pt) |
| Height         | 1.25" (90pt) |
| Margins (L/R)  | 36pt / 36pt  |
| Margins (T/B)  | 36pt / 36pt  |
| Columns        | 4            |
| Rows           | 6            |
| **Tags/Sheet** | **24**       |

Use case: Medium-small items, standard grocery shelf.

### shelf-300 (3.0" width) — DEFAULT

| Property       | Value        |
|----------------|--------------|
| Width          | 3.0" (216pt) |
| Height         | 1.25" (90pt) |
| Margins (L/R)  | 72pt / 72pt  |
| Margins (T/B)  | 36pt / 36pt  |
| Columns        | 3            |
| Rows           | 6            |
| **Tags/Sheet** | **18**       |

Use case: Standard retail shelf tag. **TagCaddy default** format.

**Margin math**: 792pt - (3 × 216pt) = 792pt - 648pt = 144pt → 72pt left + 72pt right

### shelf-325 (3.25" width)

| Property       | Value         |
|----------------|---------------|
| Width          | 3.25" (234pt) |
| Height         | 1.25" (90pt)  |
| Margins (L/R)  | 45pt / 45pt   |
| Margins (T/B)  | 36pt / 36pt   |
| Columns        | 3             |
| Rows           | 6             |
| **Tags/Sheet** | **18**        |

Use case: Wide tags for longer product names.

**Margin math**: 792pt - (3 × 234pt) = 792pt - 702pt = 90pt → 45pt left + 45pt right

### shelf-500 (5.0" width)

| Property       | Value        |
|----------------|--------------|
| Width          | 5.0" (360pt) |
| Height         | 1.25" (90pt) |
| Margins (L/R)  | 36pt / 36pt  |
| Margins (T/B)  | 36pt / 36pt  |
| Columns        | 2            |
| Rows           | 6            |
| **Tags/Sheet** | **12**       |

Use case: Extra-wide tags for large displays, end caps, promotional items.

## Tag Cell Layout

Each tag cell contains (from top to bottom):

1. **Header row**: SKU (left)
2. **Name**: Product name (bold, flexible height)
3. **Description**: Optional product description (small text)
4. **Price**: Dollar amount (bold, black, right-aligned)

### Font Sizes by Template Width

| Template Width | Name Size | Price Size |
|----------------|-----------|------------|
| < 2.5"         | 8pt       | 28pt       |
| 2.5" - 3.0"    | 9pt       | 30pt       |
| 3.0" - 5.0"    | 10pt      | 32pt       |
| > 5.0"         | 10pt      | 36pt       |

SKU is always 6pt monospace. Description is always 6pt.

### Price Color

- **Ink / Black (#000)** — not red

## Quantity Handling

When a project line has quantity > 1, the tag cell is **repeated N times** on the sheet (not a ×N badge on a single cell).

Example: Item with qty=3 produces 3 identical tag cells.

## Implementation Notes

### Preview vs. Print Fidelity

The same HTML/CSS templates are used for both in-browser preview and Playwright PDF generation. This ensures WYSIWYG behavior — the preview matches what prints.

### Versioning

Templates include a `version` field (semver) to track changes. Current version: **1.1.0**

### Registry Location

Templates are defined in `src/lib/templates/registry.ts`. HTML generation is in `src/lib/templates/html.ts`.

## Example Calculation

For `shelf-300` (3.0" width, 18-up):

```
Sheet width = 792pt (11")
Cell width = 3.0" × 72 = 216pt
Columns = 3
Total cell width = 3 × 216pt = 648pt
Remaining = 792pt - 648pt = 144pt
Left margin = 72pt, Right margin = 72pt

Sheet height = 612pt (8.5")
Cell height = 90pt
Rows = 6
Total cell height = 6 × 90pt = 540pt
Remaining = 612pt - 540pt = 72pt
Top margin = 36pt, Bottom margin = 36pt

Tags per sheet = 3 × 6 = 18
```
