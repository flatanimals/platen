# Theme gallery ↔ template registry fit

**Status:** Read-only eng review (no code, no PR)  
**Date:** 2026-09-18 (ET)  
**Sources:** Kern `docs/brand/08-theme-gallery.md` (channel inventory 2026-09-18); `src/lib/templates/registry.ts` + `html.ts` on `flatanimals/platen` main; `docs/engineering/template-measurements.md`; Phase 0.5 `docs/engineering/preview-demo.md`  
**Brand rule:** Product is **Platen only** — no CoolerTags / TagCaddy / Mako Signage branding in theme IDs, UI copy, or PDF chrome.

---

## 1. Verdict

**Themes are skins/layouts on an existing size key — not new sheet sizes.**

The registry today is a **physical sheet/grid catalog** keyed by tag width:

| Registry key | Cell | Sheet | N-up |
|--------------|------|-------|------|
| `shelf-200` | 2.0" × 1.25" | Letter landscape | 30 |
| `shelf-250` | 2.5" × 1.25" | Letter landscape | 24 |
| `shelf-300` | 3.0" × 1.25" | Letter landscape | 18 (default) |
| `shelf-325` | 3.25" × 1.25" | Letter landscape | 18 |
| `shelf-500` | 5.0" × 1.25" | Letter landscape | 12 |

Kern’s ten themes (5 legacy-DNA + 5 new) describe **in-cell composition** (hierarchy, bands, image slots, promo treatment). They do **not** change margins, columns, rows, or `tagsPerSheet`. Fit model:

```
project.templateId  ∈  {shelf-200…shelf-500}   // size / N-up
project.themeId     ∈  {10 gallery themes}     // skin / layout (orthogonal)
tag.colors?         ∈  {background, foreground, accent}  // optional per-tag override
tag.imageUrl?       ∈  optional product image
```

Do **not** mint registry keys like `shelf-300-price-hero`. That would explode the matrix (5 sizes × 10 themes = 50 sheet defs) and fight the Phase 0.5 preview/PDF path (`?template=shelf-300`).

---

## 2. Theme → registry mapping

| Theme id (Kern) | Family | Maps onto | Notes |
|-----------------|--------|-----------|-------|
| `standard-split` | Legacy-DNA | Any size key; validate first on **`shelf-300`** | Default “Brand / Package / Price” stack — closest to current `html.ts` cell |
| `price-hero` | Legacy-DNA | Prefer **`shelf-300` / `shelf-325` / `shelf-500`** | Large price; cramped on `shelf-200` |
| `image-strip` | Legacy-DNA | Prefer **`shelf-325` / `shelf-500`** (image needs width) | Requires image slot + fallback |
| `promo-flood` | Legacy-DNA | Any; stress-test color overrides on **`shelf-300`** | Background/accent heavy — print/B&W risk |
| `brand-forward` | Legacy-DNA | Any; good on **`shelf-250`+** | Brand-weighted type hierarchy |
| `stack-rail` | New | Any; start **`shelf-300`** | Vertical rail / stacked fields |
| `pack-count` | New | Prefer **`shelf-300`+** | Package callout; optional field |
| `cooler-edge` | New | Any; **`shelf-300`** | Edge band treatment — name is cooler *layout*, not CoolerTags brand |
| `dual-band` | New | Prefer **`shelf-300` / `shelf-325`** | Two horizontal bands; accent strip |
| `photo-plate` | New | Prefer **`shelf-500`** (then `shelf-325`) | Photo-forward; worst fit on `shelf-200` |

**Always-on content (gallery contract):** Brand, Package, Price. SKU/mono remains registry/html concern; optional fields must not displace price.

**Current generator gap:** `html.ts` is a single layout (SKU → name → description → black price on white). Theme ids are unused. Preview/PDF already share that HTML — theming must plug into the same functions to keep WYSIWYG.

---

## 3. Schema / API extension points (design only — do not implement yet)

### 3.1 Theme registry (orthogonal to `ShelfTemplate`)

```ts
// Future — not in registry.ts today
type ThemeId =
  | "standard-split" | "price-hero" | "image-strip" | "promo-flood" | "brand-forward"
  | "stack-rail" | "pack-count" | "cooler-edge" | "dual-band" | "photo-plate";

interface TagTheme {
  id: ThemeId;
  version: string;
  name: string;
  family: "legacy-dna" | "new";
  /** Layout recipe inside the cell; does not alter sheet grid */
  layout: "split" | "price-hero" | "image-strip" | "promo" | "brand" | "stack" | "pack" | "edge" | "dual-band" | "photo";
  requiresImage?: boolean;       // image-strip / photo-plate
  minRecommendedWidthIn?: number; // e.g. 3.0 or 5.0
  defaultColors?: TagColorTokens;
}
```

Keep `ShelfTemplate` purely geometric (`size` / `sheet` / `grid` / `tagsPerSheet`).

### 3.2 Per-tag color tokens

```ts
interface TagColorTokens {
  background: string; // CSS/hex; default #fff or theme default
  foreground: string; // primary text; default #000 / --ink
  accent: string;     // bands, promo flash, price emphasis; default theme or --press
}
```

Apply at **tag (line) grain**, not only project grain — gallery explicitly wants specials/sales denoted tag-by-tag.

### 3.3 Optional product image

```ts
interface TagData {
  // existing: name, sku, price, description?, quantity?
  brand?: string;          // align naming with Brand/Package/Price if split from name
  package?: string;
  imageUrl?: string | null;
  imageFit?: "cover" | "contain";
  colors?: Partial<TagColorTokens>;
  themeId?: ThemeId;       // override project default
}
```

PDF path must resolve images to **embeddable** URLs or data-URIs before Playwright print (no auth-walled hotlinks).

### 3.4 API / query surface (sketch)

- Preview + PDF today: `?template=shelf-300`
- Later: `?template=shelf-300&theme=price-hero` (project default theme)
- Persistence: `projects.template_id` (exists) + `projects.theme_id` (new) + per-line `colors` / `image_url` JSON columns or side table
- Do not overload `template` query param with theme ids

### 3.5 HTML generator seam

Single change shape when Quinn opens theming eng:

1. `generateTagCellHTML(tag, template, theme, colors?)`  
2. Theme picks flex structure / bands / image region  
3. Colors bind to `background`, text `color`, accent bars  
4. Sheet/grid still 100% from `ShelfTemplate`

---

## 4. Risks

| Risk | Why it matters | Mitigation when eng opens |
|------|----------------|---------------------------|
| **Print fidelity** | Preview === Playwright HTML today; colored fills + images can drift (subpixel, font embed, background graphics) | Same HTML path; golden PDF fixtures per theme × `shelf-300` (and one wide size) |
| **PDF HTML constraints** | Playwright/`@page` is not a full browser; large background images, filters, and exotic CSS may clip or omit | Stick to flex + solid colors + `<img>`; avoid filters/gradients that fail print |
| **Missing images** | `image-strip` / `photo-plate` without `imageUrl` look broken on shelf | Mandatory fallback layout (crop to non-image twin); never empty hole |
| **B&W / mono-safe** | Visual system: tags must read without color; `promo-flood` + accent-only meaning fails in warehouse B&W | Contrast floors; price always high-contrast; accent is emphasis not sole signal |
| **Narrow cells** | `shelf-200` (144pt) cannot host photo + brand + package + hero price | `minRecommendedWidthIn`; hide image themes in picker below threshold |
| **Registry confusion** | Stale `preview-demo.md` N-up counts disagree with `registry.ts` | Treat **registry.ts + template-measurements.md** as truth when documenting themes |
| **Naming / brand leak** | `cooler-edge` could be misread as CoolerTags | Docs + UI: Platen-only; describe as “cooler-door edge band,” never legacy product names |
| **TagCaddy string in registry** | `shelf-300` description still says “TagCaddy default” | Cleanup when touching registry copy (Platen default) — out of scope for this review |

---

## 5. Recommended sequencing (when Quinn opens theming eng)

Ship **2–3 themes first**, all on **`shelf-300`**, before multiplying sizes or building a full picker.

1. **`standard-split`** — closest to current cell; establishes theme plumbing + color tokens with minimal layout risk.  
2. **`price-hero`** — proves type hierarchy / price scale without images.  
3. **`dual-band` *or* `brand-forward`** — proves accent band + per-tag `background`/`foreground`/`accent` without image pipeline.

**Defer to second cut:** `image-strip`, `photo-plate` (needs image storage, embed, fallback).  
**Defer to third cut:** `promo-flood` (color/print stress), `pack-count` / `stack-rail` / `cooler-edge` (layout variants once seam is stable).  
**Size matrix:** After the first three render correctly on `shelf-300` preview+PDF, spot-check `shelf-200` (too narrow?) and `shelf-500` (photo themes). Do not block Phase 1 distributor MVP on theming.

---

## 6. Explicit non-goals (this review)

- No implementation, no PR, no picker UI  
- No CoolerTags branding or revival of legacy product names in Platen UI/PDF  
- No new `shelf-*` size keys for themes  
- Theme exploration stays parallel to Phase 1 account/retail work until Quinn schedules eng

---

## 7. Source caveat

The full `docs/brand/08-theme-gallery.md` file was not available when this note was written. Theme **ids and contracts** above follow Kern’s Platen-channel publish (2026-09-18). If the markdown file’s kebab ids differ slightly from the channel summary, **file wins** — reconcile ids in a follow-up pass without changing the orthogonal skin-vs-size conclusion.
