# Print Changed Prices (v1.1)

**Status:** Implemented
**PR:** Stacked on #22 (Shopify CSV importer)
**Related:** PRD `shopify-retailer-skin.md` §5, design `11-shopify-retailer-entry.md` §3

---

## Overview

When a CSV re-import detects price changes, the system persists those changes and enables users to create a print project containing exactly the items whose prices changed. This is the "Print changed" feature described in the Shopify retailer skin PRD.

## Schema

Two new tables track import history and price changes:

```sql
-- imports: records each import operation
CREATE TABLE imports (
  id uuid PRIMARY KEY,
  account_id uuid NOT NULL REFERENCES accounts(id),
  format text NOT NULL,           -- "shopify" or "platen"
  file_name text,
  items_created decimal(10,0),
  items_updated decimal(10,0),
  prices_changed decimal(10,0),
  created_at timestamp NOT NULL
);

-- import_price_changes: tracks individual price changes per import
CREATE TABLE import_price_changes (
  id uuid PRIMARY KEY,
  import_id uuid NOT NULL REFERENCES imports(id),
  item_id uuid NOT NULL REFERENCES items(id),
  old_price decimal(10,2) NOT NULL,
  new_price decimal(10,2) NOT NULL,
  created_at timestamp NOT NULL
);
```

Migration: `drizzle/0002_imports_price_changes.sql`

## Price Change Detection

Price changes are detected during re-import by comparing existing item prices to incoming CSV values:

1. Load existing items for the account, keyed by SKU (case-insensitive)
2. For each import row with a matching SKU:
   - Format both prices to 2 decimal places
   - If they differ, record a price change
3. After import completes, if any price changes occurred:
   - Create an `imports` record
   - Insert `import_price_changes` rows for each changed item

The detection logic handles:
- Case-insensitive SKU matching
- Price normalization (e.g., "20" == "20.00")
- Rounding to 2 decimal places before comparison

## API Routes

### GET /api/imports/[id]

Returns import details and price changes.

```json
{
  "import": {
    "id": "uuid",
    "format": "shopify",
    "fileName": "products.csv",
    "pricesChanged": "3",
    "createdAt": "2026-09-30T..."
  },
  "priceChanges": [
    {
      "id": "uuid",
      "itemId": "uuid",
      "itemName": "Tito's Vodka 750ml",
      "itemSku": "TITOS-750",
      "oldPrice": "21.99",
      "newPrice": "19.99",
      "direction": "down"
    }
  ]
}
```

### POST /api/imports/[id]/print-project

Creates a project from selected price changes.

Request:
```json
{
  "itemIds": ["uuid1", "uuid2"],
  "name": "Changed prices · Sep 30",  // optional
  "quantity": 1                        // optional, default 1
}
```

Response:
```json
{
  "success": true,
  "project": {
    "id": "uuid",
    "name": "Changed prices · Sep 30",
    "itemCount": 2
  }
}
```

## UI Flow

### Import Result Screen

After import, if prices changed:
- Shows "N prices changed" row in the result table
- Displays "Print N changed →" button linking to the review screen

### Changed Prices Review (`/dashboard/print/changed/[importId]`)

Per Kern's design (doc 11, §3a):
- Lists all changed items with old → new price
- Shows direction arrows (▲ up / ▼ down) - never color-coded
- Checkboxes to select/deselect items
- Items with no price shown with amber warning, excluded from selection
- "Print these N" primary action (press orange)
- Qty per tag input (applies to all)
- Creates a normal project and routes to preview

## Constraints

- Generated SKUs (`sku_generated`) are hidden, never printed
- `compare_at_price` is stored but never rendered on tags
- Shopify handles/IDs are never shown on tags
- Works for any tenant's CSV import (not Shopify-specific)

## Tests

Unit tests in `src/lib/print-changed.test.ts` cover:
- Price change detection (increase, decrease, same)
- Price normalization and rounding
- SKU case-insensitivity
- Re-import idempotency
- Project name generation
