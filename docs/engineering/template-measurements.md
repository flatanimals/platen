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
| Margins  | 0.5"          | 36pt           |
| Grid Gap | 0.25"         | 18pt           |

**Usable area**: 10" × 7.5" (720pt × 540pt)

## Tag Cell Height

All templates share a standard cell height:

| Property | Value (inches) | Value (points) |
|----------|---------------|----------------|
| Height   | 1.25"         | 90pt           |

## Template Registry

### shelf-200 (2.0" width)

| Property     | Value    |
|--------------|----------|
| Width        | 2.0" (144pt) |
| Height       | 1.25" (90pt) |
| Columns      | 4        |
| Rows         | 5        |
| Tags/Sheet   | 20       |

Use case: Compact tags for small items, tight shelf spacing.

### shelf-250 (2.5" width)

| Property     | Value    |
|--------------|----------|
| Width        | 2.5" (180pt) |
| Height       | 1.25" (90pt) |
| Columns      | 3        |
| Rows         | 5        |
| Tags/Sheet   | 15       |

Use case: Medium-small items, standard grocery shelf.

### shelf-300 (3.0" width) — DEFAULT

| Property     | Value    |
|--------------|----------|
| Width        | 3.0" (216pt) |
| Height       | 1.25" (90pt) |
| Columns      | 3        |
| Rows         | 5        |
| Tags/Sheet   | 15       |

Use case: Standard retail shelf tag. **TagCaddy default** format.

### shelf-325 (3.25" width)

| Property     | Value    |
|--------------|----------|
| Width        | 3.25" (234pt) |
| Height       | 1.25" (90pt) |
| Columns      | 3        |
| Rows         | 5        |
| Tags/Sheet   | 15       |

Use case: Wide tags for longer product names.

### shelf-500 (5.0" width)

| Property     | Value    |
|--------------|----------|
| Width        | 5.0" (360pt) |
| Height       | 1.25" (90pt) |
| Columns      | 2        |
| Rows         | 5        |
| Tags/Sheet   | 10       |

Use case: Extra-wide tags for large displays, end caps, promotional items.

## Tag Cell Layout

Each tag cell contains (from top to bottom):

1. **Header row**: SKU (left), quantity badge (right, if qty > 1)
2. **Name**: Product name (bold, flexible height)
3. **Description**: Optional product description (small text)
4. **Price**: Dollar amount (bold, red, right-aligned)

### Font Sizes by Template Width

| Template Width | Name Size | Price Size |
|----------------|-----------|------------|
| < 2.5"         | 8pt       | 12pt       |
| 2.5" - 3.0"    | 9pt       | 14pt       |
| > 3.0"         | 10pt      | 16pt       |

SKU is always 6pt monospace. Description is always 6pt.

## Implementation Notes

### Preview vs. Print Fidelity

The same HTML/CSS templates are used for both in-browser preview and Playwright PDF generation. This ensures WYSIWYG behavior — the preview matches what prints.

### Versioning

Templates include a `version` field (semver) to track changes. When template dimensions or layouts change, bump the version.

### Registry Location

Templates are defined in `src/lib/templates/registry.ts`. HTML generation is in `src/lib/templates/html.ts`.

## Example Calculation

For `shelf-300` (3.0" width):

```
Usable width = 792pt - (2 × 36pt) = 720pt
Cell width = 3.0" × 72 = 216pt
Gap = 18pt

Columns = floor((720 + 18) / (216 + 18)) = floor(738 / 234) = 3
```

Remaining horizontal space is left as additional margin on the right.
