# Shopify CSV Import

Platen supports importing products directly from Shopify's standard product export CSV. This document details the column mapping and known limitations.

## Quick Start

1. In Shopify Admin, go to **Products** → **Export**
2. Select products and export as CSV
3. In Platen, navigate to **Import**
4. Upload the CSV file (format is auto-detected)
5. Review the preview and click **Confirm Import**

## Supported Formats

The parser auto-detects both current and legacy Shopify export formats:

| Format | Key Headers |
|--------|-------------|
| **Current** | `URL handle`, `SKU`, `Barcodes`, `Price`, `Compare-at price` |
| **Legacy** | `Handle`, `Variant SKU`, `Variant Barcode`, `Variant Price`, `Variant Compare At Price` |

## Column Mapping

| Shopify Column | Platen Field | Notes |
|----------------|--------------|-------|
| `Handle` / `URL handle` | `external_id` (prefix) | Combined with options: `shopify:{handle}:{options}` |
| `Title` | `item.name` (base) | Item name combines title with option values |
| `Vendor` | `brand.name` | Blank → "Unbranded" |
| `Option1/2/3 Value` | `item.name` (suffix), `package.name` | Appended to title; `Default Title` filtered out |
| `SKU` / `Variant SKU` | `item.sku` | Primary upsert key; fallback to barcode or generated |
| `Barcodes` / `Variant Barcode` | `item.upc` | Supports typed format: `upc:123;gtin:456` |
| `Price` / `Variant Price` | `item.price` | **Required** — rows without price are skipped |
| `Compare-at price` / `Variant Compare At Price` | `item.compare_at_price` | Stored for future "Was/Now" rendering |
| `Status` | — | `draft`/`archived` rows skipped and counted |
| `Gift Card` | — | Gift cards skipped |

### Mapping Details

#### Brand Mapping
- **Vendor** column → `brand.name`
- Case-insensitive matching: "Threads Co" and "THREADS CO" are the same brand
- Empty Vendor → "Unbranded"

#### Package Mapping
- **Option values** → `package.name`
- Example: options `["750ml", "6pk"]` → package "750ml / 6pk"
- `Default Title` option → no package (null)
- Each unique (brand, options) combination creates one package

#### Item Mapping
- **SKU** → `item.sku` (primary upsert key)
- Item name = Title + option values (e.g., "Cotton Tee - Small / Blue")
- "Default Title" option values are filtered out
- Each variant row creates one item

#### SKU Fallback Order

When `SKU` is blank, the upsert key falls back:
1. **Barcode** — use barcode value as SKU
2. **Generated** — synthesize from handle + options: `{HANDLE}-{OPTIONS}`

Generated SKUs are flagged and marked `sku_generated = true` in the database. **Generated SKUs never print on tags.**

Examples:
- `cotton-tee` + options `["Small", "Blue"]` → `COTTON-TEE-SMALLBLUE`
- `simple-product` + no options → `SIMPLE-PRODUCT-DEFAULT`

#### Barcode Parsing

The `Barcodes` field supports multiple formats:

| Input | Extracted UPC |
|-------|---------------|
| `123456789012` | `123456789012` |
| `upc:123456789012` | `123456789012` |
| `upc:123;gtin:456;internal` | `123` (upc preferred) |
| `gtin:456789012345` | `456789012345` |
| `INTERNAL-ONLY` | none; flagged as odd barcode, with a row warning |
| `'012345678905` | `012345678905` (leading apostrophe dropped) |
| `0 12345 67890 5`, `012-345-678905` | `012345678905` (spaces/dashes removed) |
| `12345678905` | `012345678905` if the padded value is a valid UPC-A (lost leading zero restored, row warning) |
| `8.5E+11` | none; flagged as odd barcode (digits already lost), row warning says to re-export as text |

Priority: `upc:` > `gtin:` > digit-only values. Leading zeros that are present are always kept.
A blank cell counts as "no barcode"; a non-blank cell with no usable value counts as "odd barcode" (#52).

#### External ID
Each variant gets a stable external_id for tracking:

```
shopify:{handle}:{option1}:{option2}:{option3}
```

Example: `shopify:cotton-tee:Small:Blue`

## Multi-Row Products

Shopify exports use multiple rows for products with variants:

```csv
Handle,Title,Vendor,Option1 Value,Variant SKU,Variant Price
cotton-tee,Cotton Tee,Threads Co,Small,TEE-S,24.99
cotton-tee,,,Medium,TEE-M,24.99
cotton-tee,,,Large,TEE-L,24.99
```

- First row contains Title/Vendor (product-level data)
- Subsequent rows omit Title/Vendor but share the Handle
- All variants of the same Handle belong to the same product

## Skip and Flag Rules

### Skipped Rows (not imported)

| Reason | Condition |
|--------|-----------|
| `draft` | Product status is "draft" |
| `archived` | Product status is "archived" |
| `no_price` | Price field is blank |
| `gift_card` | Gift Card column is "true" |
| `image_only` | Row has no SKU, barcode, price, or options (image-only continuation row) |

### Flagged Rows (imported with warning)

| Reason | Condition |
|--------|-----------|
| `no_sku` | SKU field is blank (uses fallback) |
| `no_barcode` | Barcode field is blank |
| `odd_barcode` | Barcode contains no UPC/GTIN/digit-only values |

## Idempotent Re-Import

Re-importing the same file will:
- **Update** existing items matched by SKU (case-insensitive)
- **Create** new items for new SKUs
- **Not** create duplicates
- **Report** changed prices: "N prices changed"

Upsert key order:
1. SKU (case-insensitive match on `account_id, sku`)
2. Barcode (if no SKU)
3. Handle + options (if no SKU or barcode)

## Preview UI

The preview shows counts matching Kern's design:

| Term | Meaning |
|------|---------|
| **products** | Unique Shopify products (by Handle) |
| **tags** | Variants that will become items (importable rows) |
| **skipped** | Rows not imported (with breakdown by reason) |
| **flagged** | Rows imported with warnings |

## Testing

Unit tests cover the parser module (54 test cases):

```bash
npm test
```

Test cases include:
- Single-variant product parsing
- Multi-variant product parsing (shared Handle)
- Current vs legacy header format detection
- Blank SKU → barcode fallback → generated fallback
- Typed barcode parsing (`upc:`, `gtin:`)
- Blank barcode handling
- Draft/archived status → skip
- Gift card → skip
- Image-only rows → skip
- No price → skip
- Vendor-to-brand mapping
- Default Title filtering
- Re-import idempotency
- Price change detection

## File Locations

| File | Purpose |
|------|---------|
| `src/lib/shopify-csv.ts` | Parser and mapper module |
| `src/lib/shopify-csv.test.ts` | Unit tests (54 cases) |
| `src/fixtures/shopify-export-sample.csv` | Legacy format fixture |
| `src/fixtures/shopify-export-current.csv` | Current format fixture |
| `src/app/api/import/route.ts` | API route with format detection |
| `src/app/dashboard/import/page.tsx` | Import UI with Shopify support |

## Demo Tenant

The **Trendy Threads** demo tenant (`shopify@demo.platen.app` / `demo123`) uses this import flow:
- Catalog seeded from `shopify-export-sample.csv`
- Products across multiple brands (Threads & Co, Brewed Awakenings, Lumina Home, etc.)
- Ready-to-preview projects with quantities

See [demo-seeds.md](./demo-seeds.md) for full tenant details.
