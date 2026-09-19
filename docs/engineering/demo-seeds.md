# Multi-Tenant Demo Seeds

Platen ships with **four demo tenants** to showcase different use cases and help close sales. Each tenant has isolated data, a unique login, and ready-to-preview projects.

## Quick Start

```bash
# Start Postgres
docker compose up -d

# Push schema (if not already done)
npm run db:push

# Seed all demo tenants
npm run db:seed

# Start dev server
npm run dev
```

Then navigate to http://localhost:3847

## Demo Matrix

| Tenant | Email | Password | Use Case | Demo Path |
|--------|-------|----------|----------|-----------|
| **Valley Beverage Distributors** | `beer@demo.platen.app` | `demo123` | Beer wholesaler with retail accounts | Accounts → Joe's → Pricing → Projects → Preview |
| **Quick Mart** | `cstore@demo.platen.app` | `demo123` | Independent convenience store | Projects → Weekly Sale Tags → Preview |
| **Fresh Valley Market** | `grocery@demo.platen.app` | `demo123` | Grocery store with departments | Projects → Weekly Ad Tags → Preview |
| **Premium Spirits Co** | `spirits@demo.platen.app` | `demo123` | Wine/spirits distributor | Accounts → Total Wine → Projects → Preview |

## Tenant Details

### 1. Valley Beverage Distributors (Beer Distributor)

**Email:** `beer@demo.platen.app`  
**Password:** `demo123`  
**Owner:** Mike Rodriguez

**Use case:** Wholesale beer distributor serving retail accounts (independent stores + chain locations). Demonstrates the core Platen workflow: catalog management, per-account pricing, and account-linked print runs.

**Catalog:**
- 5 craft beer brands (Sierra Nevada, Lagunitas, New Belgium, Founders, Stone)
- 11 package configurations (6-packs, 12-packs, cases)
- 16 items with UPCs

**Retail accounts (doors):**
- Joe's Package Store (independent, volume pricing)
- Circle K #4521 (chain)
- Quick Stop Liquors (independent)
- 7-Eleven #8832 (chain)
- Corner Convenience (independent)
- Hannaford #127 (grocery chain)

**Projects:**
1. **Joe's Weekly Tags** — Account-linked to Joe's, uses account pricing, 6 items with quantities
2. **New Products Showcase** — Catalog prices, 5 items
3. **Circle K #4521 Reset** — Chain account, 4 items

**Demo flow:**
1. Sign in as `beer@demo.platen.app`
2. Go to **Accounts** → Click **Joe's Package Store**
3. Click **Pricing** to see door-specific prices vs catalog
4. Go to **Projects** → Click **Joe's Weekly Tags**
5. Note the green "Account" badge and account-specific prices
6. Click **Preview** to see tags
7. Click **Download PDF** to generate print-ready tags

---

### 2. Quick Mart (C-Store)

**Email:** `cstore@demo.platen.app`  
**Password:** `demo123`  
**Owner:** Sarah Chen

**Use case:** Independent convenience store with a simpler catalog (energy drinks, snacks, sodas). Demonstrates "self-as-door" model where the single store is its own customer for account pricing.

**Catalog:**
- 5 brands (Monster, Red Bull, Frito-Lay, Hostess, Coca-Cola)
- 10 package configurations
- 14 items

**Retail accounts:**
- Quick Mart (Main Store) — self-as-door

**Projects:**
1. **Weekly Sale Tags** — Featured items with sale prices, 5 items
2. **New Arrivals** — Catalog prices, 5 items

**Demo flow:**
1. Sign in as `cstore@demo.platen.app`
2. Go to **Projects** → Click **Weekly Sale Tags**
3. Click **Preview** to see energy drink and snack tags
4. Click **Download PDF**

---

### 3. Fresh Valley Market (Grocery)

**Email:** `grocery@demo.platen.app`  
**Password:** `demo123`  
**Owner:** Linda Patel

**Use case:** Grocery store with department-based catalog (produce, dairy, bakery, deli, organic). Demonstrates how Platen works for traditional grocery shelf tags.

**Catalog:**
- 5 departments as "brands" (Fresh Produce, Valley Dairy, Artisan Bakery, Deli Counter, Organic Choice)
- 14 package configurations (by weight, each, dozen, etc.)
- 20 items

**Retail accounts:**
- Fresh Valley Market — self-as-store

**Projects:**
1. **Weekly Ad Tags** — This week's advertised specials, 6 items
2. **Summer Produce Feature** — Seasonal produce tags, 5 items
3. **Deli Counter Specials** — Deli department tags, 4 items

**Demo flow:**
1. Sign in as `grocery@demo.platen.app`
2. Go to **Projects** → Click **Weekly Ad Tags**
3. Click **Preview** to see grocery-style tags
4. Try different projects for different departments

---

### 4. Premium Spirits Co (Wine & Spirits Distributor)

**Email:** `spirits@demo.platen.app`  
**Password:** `demo123`  
**Owner:** James Thornton

**Use case:** Wine and spirits distributor serving liquor stores and on-premise accounts (bars/restaurants). Demonstrates:
- Premium goods that need quality, professional tags (stresses the "press metaphor")
- Higher price points where accuracy matters
- Mix of retail and on-premise accounts

**Why this tenant:** Wine/spirits distribution is a natural fit for Platen beyond beer. Premium products justify professional printed tags, and the mix of retail stores and restaurant accounts shows flexibility.

**Catalog:**
- 6 brands (Maker's Mark, Tito's, Hendrick's, Don Julio, Kendall-Jackson, Josh Cellars)
- 13 package configurations (750ml, 1L, 1.75L, magnums)
- 22 items

**Retail accounts:**
- Downtown Liquors (independent retail)
- Total Wine #312 (chain, volume pricing)
- The Whiskey Bar (on-premise/bar)
- Vintage Wine & Spirits (independent, wine focus)
- The Capital Grille (restaurant chain)

**Projects:**
1. **Downtown Liquors Shelf Tags** — Account pricing, 5 items
2. **Total Wine Bourbon Feature** — Endcap display, 4 items
3. **California Wine Showcase** — Trade show catalog, 8 items
4. **Vintage Wine Shelf Reset** — Wine store focus, 6 items

**Demo flow:**
1. Sign in as `spirits@demo.platen.app`
2. Go to **Accounts** → Click **Total Wine #312**
3. Click **Pricing** to see volume discount pricing
4. Go to **Projects** → Click **Total Wine Bourbon Feature**
5. Click **Preview** to see premium spirit tags
6. Compare with **California Wine Showcase** (catalog prices, no account link)

---

## Seed Behavior

### Wipe and Reseed

The seed script performs a **full wipe** before seeding:

```bash
npm run db:seed
```

⚠️ **Warning:** This deletes ALL existing data (accounts, users, brands, items, projects, etc.) and creates fresh demo data.

### Idempotent

Running the seed multiple times produces the same result — the database is wiped each time.

### Data Isolation

Each tenant has completely isolated data:
- Separate `accounts` row
- Separate owner user with unique email
- All catalog data (brands, packages, items) scoped to account
- All projects and customers scoped to account

## Extending the Seeds

### Adding a New Tenant

1. Create a new file in `src/db/seeds/`:

```typescript
// src/db/seeds/my-tenant.ts
import type { SeedContext, TenantSeedResult } from "./types";

export async function seedMyTenant(ctx: SeedContext): Promise<TenantSeedResult> {
  const { db } = ctx;
  // ... create account, user, brands, items, projects
  return {
    tenantName: "My Tenant",
    email: "tenant@demo.platen.app",
    password: "demo123",
    accountId: account.id,
    stats: { ... },
  };
}
```

2. Register in `src/db/seeds/index.ts`:

```typescript
import { seedMyTenant } from "./my-tenant";

const tenants: TenantSeed[] = [
  // ... existing tenants
  {
    name: "My Tenant",
    description: "Description for console output",
    seed: seedMyTenant,
  },
];
```

### Modifying Existing Tenants

Edit the corresponding file in `src/db/seeds/`:
- `beer-distributor.ts` — Beer wholesaler
- `c-store.ts` — Convenience store
- `grocery.ts` — Grocery store
- `wine-spirits.ts` — Wine/spirits distributor

### Images

Images are **optional** and not included in seeds. The schema supports `imageUrl` fields but they are left null to avoid broken images on tags. If you need images:

1. Add image URLs to items in the seed files
2. Ensure URLs are publicly accessible
3. Tags will display images when available

## File Structure

```
src/db/
├── schema.ts              # Drizzle schema (unchanged)
├── seed.ts                # Entry point (re-exports seeds/index)
└── seeds/
    ├── index.ts           # Orchestrator (wipe + seed all tenants)
    ├── types.ts           # Shared types
    ├── beer-distributor.ts
    ├── c-store.ts
    ├── grocery.ts
    └── wine-spirits.ts
```

## Troubleshooting

### "DATABASE_URL environment variable is required"

Ensure `.env.local` exists with a valid DATABASE_URL:

```
DATABASE_URL=postgresql://platen:platen_dev_password@localhost:5432/platen
```

### "relation does not exist"

Run schema push before seeding:

```bash
npm run db:push
npm run db:seed
```

### "duplicate key value violates unique constraint"

The seed wipes the database first, so this shouldn't happen. If it does, check for leftover data or schema issues:

```bash
npm run db:push  # Reset schema
npm run db:seed  # Fresh seed
```
