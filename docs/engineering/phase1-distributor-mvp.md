# Phase 1: Distributor MVP

This document describes the Phase 1 schema additions and how to demo the account-based print path.

## UI Terminology

Per Kern's Phase 1 UX pack (`docs/brand/07-phase-1-account-ux.md`):
- Nav shows **Accounts** (retail doors)
- Clear distinction between **catalog price** (house price) and **account price** (door price)
- Preview chrome shows account context when project is account-linked

Schema tables remain `customers` / `retails` for clarity.

## Schema Changes

### New Tables

#### `customers` (Retail Doors / "Accounts" in UI)
Tenant-scoped retail customers representing the doors/stores a distributor serves.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `accountId` | UUID | FK to accounts (tenant) |
| `name` | TEXT | Customer/store name |
| `chain` | TEXT | Chain name (nullable, e.g. "Circle K", "7-Eleven") |
| `address` | TEXT | Street address (nullable) |
| `city` | TEXT | City (nullable) |
| `state` | TEXT | State (nullable) |
| `zip` | TEXT | ZIP code (nullable) |
| `externalId` | TEXT | External system ID (nullable, unique per account when present) |
| `createdAt` | TIMESTAMP | Created timestamp |
| `updatedAt` | TIMESTAMP | Updated timestamp |

**Index:** Unique on `(accountId, externalId)` where `externalId IS NOT NULL`

#### `retails` (Item × Customer Pricing)
Per-customer pricing for items. When a project is linked to a customer, the PDF/preview uses retail prices from this table when available.

| Column | Type | Description |
|--------|------|-------------|
| `id` | UUID | Primary key |
| `accountId` | UUID | FK to accounts (tenant) |
| `customerId` | UUID | FK to customers |
| `itemId` | UUID | FK to items |
| `price` | DECIMAL(10,2) | Customer-specific price |
| `createdAt` | TIMESTAMP | Created timestamp |
| `updatedAt` | TIMESTAMP | Updated timestamp |

**Index:** Unique on `(customerId, itemId)`

### Modified Tables

#### `items`
- Added `upc` (TEXT, nullable) - UPC/barcode field

#### `projects`
- Added `customerId` (UUID, nullable) - FK to customers. When set, preview/PDF use retail prices for that customer.

## API Routes

### Customers
- `GET /api/customers` - List all customers for the account
- `POST /api/customers` - Create a new customer
- `GET /api/customers/[id]` - Get customer details
- `PATCH /api/customers/[id]` - Update customer
- `DELETE /api/customers/[id]` - Delete customer (cascades to retails)

### Retails
- `GET /api/retails?customerId=<id>` - List retail prices for a customer
- `POST /api/retails` - Create/update single retail price
- `POST /api/retails` (with `prices` array) - Bulk upsert retail prices for a customer
- `DELETE /api/retails/[id]` - Delete a retail price

### Projects (Updated)
- `POST /api/projects` - Now accepts optional `customerId`
- `PATCH /api/projects/[id]` - Now accepts optional `customerId`

## UI Pages

### `/dashboard/customers` (Nav label: "Accounts")
- List all retail accounts (doors)
- Shows account name, chain (badge), location, external ID
- Actions: Pricing, Edit, Delete

### `/dashboard/customers/new`
- Create new account form
- Fields: name, chain, address, city, state, zip, externalId

### `/dashboard/customers/[id]`
- Account detail view
- Shows account info, account prices, linked projects
- Clear "Account Prices" section (vs catalog prices)

### `/dashboard/customers/[id]/edit`
- Edit account form

### `/dashboard/customers/[id]/pricing`
- Price editor for setting account-specific (door) prices
- Table headers clearly show "Catalog Price (house)" vs "Account Price (door)"
- Shows all items with catalog price and editable account price
- Filter by name/SKU/brand
- Bulk save

### Projects (Updated)
- New/Edit forms include "Account (retail door)" dropdown
- Project detail shows account context box (green) when linked
- Item list shows price source: "account" (green) or "catalog" (gray)

### Preview (Updated)
- Shows account context bar when project has account (green box with door/chain)
- Shows "Using catalog prices" notice when no account linked
- Uses account prices in tag previews

## Price Resolution Logic

When generating tags (preview or PDF):

1. If project has no `customerId`: use `items.price` (catalog price)
2. If project has `customerId`:
   - Look up `retails` row for `(customerId, itemId)`
   - If found: use `retails.price`
   - If not found: fall back to `items.price`

## Demo Walkthrough

### Prerequisites
```bash
# Start Postgres
docker compose up -d postgres

# Push schema
npm run db:push

# Seed demo data
npm run db:seed

# Start dev server
npm run dev
```

### Demo Steps

1. **Sign in**
   - Email: `demo@example.com`
   - Password: `demo123`

2. **View Customers**
   - Navigate to **Customers** in the nav
   - See 5 seeded customers (2 chain stores, 3 independents)

3. **View Customer Pricing**
   - Click on "Joe's Package Store"
   - Click **Pricing** to see their custom prices
   - Note the price differences from catalog

4. **View Customer-Linked Project**
   - Navigate to **Projects**
   - Open "Joe's Weekly Tags" (linked to Joe's Package Store)
   - Note the green customer badge
   - Item prices shown are Joe's retail prices

5. **Preview with Customer Prices**
   - Click **Preview** on the project
   - Tags display customer retail prices
   - Customer badge shown at top

6. **Generate PDF**
   - Click **Generate PDF**
   - Downloaded PDF uses customer retail prices

7. **Compare: Catalog Prices**
   - Go back to Projects
   - Open "New Products Catalog" (no customer)
   - Preview shows catalog prices
   - No customer badge

8. **Set New Pricing**
   - Go to Customers → Corner Convenience → Pricing
   - Set custom prices for some items
   - Save
   - Create a new project linked to this customer
   - Preview shows the new prices

## CSV Import

The import now supports an optional `item_upc` column:

```csv
brand_name,package_name,item_name,item_sku,item_price,item_upc
Sierra Nevada,6-Pack Bottles,Pale Ale,SN-PA-6PK,10.99,075490001021
```

## Known Limitations

- No bulk customers/retails CSV import (items import only)
- No chain-specific templates (theming out of scope)
- No price modifiers/promos
- Sync PDF generation only (no async jobs)

## File Structure

```
src/
├── db/schema.ts              # Updated with customers, retails
├── app/
│   ├── api/
│   │   ├── customers/        # Customer CRUD API
│   │   ├── retails/          # Retail pricing API
│   │   ├── projects/         # Updated for customerId
│   │   └── import/           # Updated for UPC
│   └── dashboard/
│       └── customers/        # Customer UI pages
└── components/Nav.tsx        # Updated with Customers link
```
