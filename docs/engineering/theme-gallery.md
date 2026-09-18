# Platen Theme Gallery

This document describes the theme system for Platen shelf tags and how to demo all 10 themes.

## Architecture Overview

Themes are **orthogonal to shelf templates** (size/N-up keys):

- **Templates** (`shelf-200`, `shelf-250`, `shelf-300`, `shelf-325`, `shelf-500`) define the **physical sheet grid**: cell width, N-up count, margins.
- **Themes** define **in-cell composition**: hierarchy, bands, image slots, promo treatment.

The sheet grid is 100% from `ShelfTemplate`; themes only affect cell rendering.

```
project.templateId  ∈  {shelf-200…shelf-500}   // size / N-up
project.themeId     ∈  {10 gallery themes}     // skin / layout (orthogonal)
tag.colors?         ∈  {background, foreground, accent}  // optional per-tag override
tag.imageUrl?       ∈  optional product image
```

We do **NOT** mint registry keys like `shelf-300-price-hero`. That would explode the matrix and fight the existing preview/PDF path.

## Theme Registry

Location: `src/lib/templates/themes.ts`

### Legacy-DNA Themes (5)

| Theme ID | Name | Description |
|----------|------|-------------|
| `standard-split` | Standard Split | Classic Brand / Package / Price stack layout (default) |
| `price-hero` | Price Hero | Large price emphasis with compact brand/package |
| `image-strip` | Image Strip | Product image strip with brand and price |
| `promo-flood` | Promo Flood | Background accent flood for promotional items |
| `brand-forward` | Brand Forward | Brand-weighted typography hierarchy |

### New Themes (5)

| Theme ID | Name | Description |
|----------|------|-------------|
| `stack-rail` | Stack Rail | Vertical rail with stacked fields |
| `pack-count` | Pack Count | Package quantity callout badge |
| `cooler-edge` | Cooler Edge | Edge band treatment for cooler door displays |
| `dual-band` | Dual Band | Two horizontal bands with accent strip |
| `photo-plate` | Photo Plate | Photo-forward layout with product image |

## Per-Tag Color Tokens

Each tag can optionally override the theme's default colors:

```ts
interface TagColorTokens {
  background: string;  // CSS/hex; default #fff or theme default
  foreground: string;  // primary text; default #000
  accent: string;      // bands, promo flash, price emphasis
}
```

Apply at **tag (line) grain**, not only project grain — gallery explicitly wants specials/sales denoted tag-by-tag.

## Color Presets (Extension Points)

Pre-defined color presets for common retail use cases. These provide quick color application hooks:

| Preset ID | Name | Use Case |
|-----------|------|----------|
| `default` | Default | Use theme default colors |
| `promo-yellow` | Promo Yellow | Yellow background for promotional items |
| `sale-red` | Sale Red | Red accent for sale items |
| `cooler-ink` | Cooler Ink | Blue tones for cooler/refrigerated section |
| `clearance` | Clearance | Orange/red for clearance items |
| `new-item` | New Item | Green highlight for new products |
| `organic` | Organic | Earth tones for organic products |

### Using Color Presets

```ts
import { getColorPreset, type ColorPresetId } from "@/lib/templates/themes";

// Get preset colors
const saleColors = getColorPreset("sale-red");

// Apply to tag
const tag: TagData = {
  name: "Product Name",
  sku: "SKU-001",
  price: "9.99",
  colors: saleColors.colors,  // Apply preset colors to this tag
};
```

### UI Components

- `ColorPresetPicker` - Full picker with color swatches
- `ColorSwatchPreview` - Compact swatch preview for lists

```tsx
import { ColorPresetPicker } from "@/components/preview";

<ColorPresetPicker
  selectedId={colorPresetId}
  onSelect={setColorPresetId}
  compact={false}  // or true for dropdown
/>
```

## Image Themes

Two themes require images (`image-strip`, `photo-plate`). When `imageUrl` is missing:

- Graceful fallback displays a placeholder with "No image" or "No product image" text
- The tag remains fully usable with brand/package/price visible
- No broken image icons or layout collapse

### Image Fallback Configuration (Extension Point)

Fallback behavior is configurable per-theme:

```ts
interface ImageFallbackConfig {
  showPlaceholder: boolean;
  placeholderText: string;
  placeholderBackground: string;
  placeholderTextColor: string;
}
```

Use `getImageFallbackConfig(themeId)` to get the appropriate fallback config for a theme.

## Width Recommendations

Some themes have minimum recommended widths:

| Theme | Min Width |
|-------|-----------|
| `price-hero` | 3.0" |
| `image-strip` | 3.25" |
| `brand-forward` | 2.5" |
| `pack-count` | 3.0" |
| `dual-band` | 3.0" |
| `photo-plate` | 3.25" |

Themes below their minimum width will appear cramped. The UI shows a warning and disables selection for unsuitable widths.

## API & URL Parameters

Preview and PDF endpoints now accept a `theme` parameter:

```
GET /api/projects/[id]/pdf?template=shelf-300&theme=price-hero
```

- `template`: Size key (default: `shelf-300`)
- `theme`: Theme ID (default: `standard-split`)

## Demo: Testing All 10 Themes

### Prerequisites

1. Start the dev server: `npm run dev`
2. Sign in with demo credentials: `demo@example.com` / `demo123`
3. Navigate to a project with items (e.g., "Joe's Weekly Tags")

### Theme Demo Steps

1. Go to **Projects** → select a project → **Preview**
2. Use the **Theme** dropdown to select each theme
3. The preview updates immediately (WYSIWYG)
4. Click **Generate PDF** to verify PDF matches preview

### Quick Theme Tour

```bash
# Standard Split (default) - Classic layout
/api/projects/[id]/pdf?template=shelf-300&theme=standard-split

# Price Hero - Large centered price
/api/projects/[id]/pdf?template=shelf-300&theme=price-hero

# Dual Band - Top brand bar, bottom price bar
/api/projects/[id]/pdf?template=shelf-300&theme=dual-band

# Promo Flood - Yellow background with SALE badge
/api/projects/[id]/pdf?template=shelf-300&theme=promo-flood

# Brand Forward - Large uppercase brand
/api/projects/[id]/pdf?template=shelf-300&theme=brand-forward

# Stack Rail - Left green rail
/api/projects/[id]/pdf?template=shelf-300&theme=stack-rail

# Pack Count - Pack count badge (e.g., "6PK")
/api/projects/[id]/pdf?template=shelf-300&theme=pack-count

# Cooler Edge - Right blue edge band
/api/projects/[id]/pdf?template=shelf-300&theme=cooler-edge

# Image Strip - Side image area (with fallback)
/api/projects/[id]/pdf?template=shelf-325&theme=image-strip

# Photo Plate - Top image area (with fallback)
/api/projects/[id]/pdf?template=shelf-500&theme=photo-plate
```

## Implementation Details

### Key Files

- `src/lib/templates/themes.ts` - Theme registry and types
- `src/lib/templates/html.ts` - Theme-aware HTML generation
- `src/lib/pdf.ts` - PDF generation with theme support
- `src/components/preview/ThemeSelector.tsx` - Theme picker UI
- `src/components/preview/SheetPreview.tsx` - Preview with theme rendering

### WYSIWYG Guarantee

The same `generateThemedTagCellHTML()` function is used for both:
- In-browser preview (React components)
- PDF generation (Playwright)

This ensures the preview matches what prints.

### Adding New Themes

1. Add theme ID to `ThemeId` union type in `themes.ts`
2. Add theme definition to `TAG_THEMES` record
3. Add render function in `html.ts` (e.g., `renderMyTheme()`)
4. Add case to switch in `generateThemedTagCellHTML()`

## Brand Note

Product name is **Platen only** — no CoolerTags / TagCaddy branding in theme IDs, UI copy, or PDF chrome. Note: `cooler-edge` is a layout name referring to cooler-door edge band treatment, not a brand reference.
