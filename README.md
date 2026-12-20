# Platen

SMB-first multi-tenant SaaS for retail shelf tags and POS print materials.

## Features

- **Multi-tenant accounts** - Each business gets their own isolated account
- **Catalog hierarchy** - Organize products with Brands → Packages → Items structure
- **Items catalog** - Manage products with name, SKU, price, and description
- **Projects** - Create tag projects and attach items from your catalog
- **PDF generation** - Generate print-ready shelf tags from any project
- **Agent-ready MCP** - Local stdio MCP server over a typed Platen service layer (`npm run mcp`)
- **Eval harness** - Deterministic CSV + tool-use evals (`npm run eval`) with no API keys required

## Catalog Hierarchy

Platen uses a retail-style catalog organization:

```
Brand (account-scoped)
├── name, description, manufacturerName (optional)
└── Packages (belong to a brand)
    ├── name, size, unit, description
    └── Items (optionally linked to a package)
        └── name, sku, price, description
```

- **Brands** represent product lines (e.g., "Organic Valley", "Nature's Best")
- **Packages** define product configurations under a brand (e.g., "Gallon", "6-Pack", "Family Size")  
- **Items** are the actual products that can optionally be linked to a package

This structure supports cascading selection in the UI: first choose a brand, then a package for that brand.

## Tech Stack

- **Next.js 14** (App Router) + TypeScript
- **Tailwind CSS** for styling
- **PostgreSQL 16** via Docker
- **Drizzle ORM** for database access
- **Auth.js** (v5) for authentication
- **Playwright** for PDF generation

## Prerequisites

- Node.js 18+
- Docker & Docker Compose
- npm

## Quick Start

### 1. Clone and install

```bash
git clone https://github.com/flatanimals/platen.git
cd platen
npm install
```

### 2. Environment setup

```bash
cp .env.example .env.local
```

Generate an auth secret and add it to `.env.local`:

```bash
openssl rand -base64 32
```

Your `.env.local` should look like:

```
DATABASE_URL=postgresql://platen:platen_dev_password@localhost:5432/platen
AUTH_SECRET=your-generated-secret-here
NEXTAUTH_URL=http://localhost:3847
```

### 3. Start the database

```bash
docker-compose up -d
```

### 4. Apply database migrations

```bash
DATABASE_URL=postgresql://platen:platen_dev_password@localhost:5432/platen npm run db:migrate
```

Use the same `DATABASE_URL` as in your `.env.local` (`npm run db:migrate:local` reads it from `.env.local` for you). On a fresh database this creates every table and records each migration in `drizzle.__drizzle_migrations`.

> **Already have a local DB built with `db:push`?** Don't run `db:migrate` on it directly. Mark it first, then migrate:
>
> ```bash
> export DATABASE_URL=postgresql://platen:platen_dev_password@localhost:5432/platen
> npm run db:baseline-mark -- --dry-run   # check only
> npm run db:baseline-mark                # record the baseline
> npm run db:migrate
> ```
>
> If the dry run reports the `accounts_skin_check` CHECK missing (`db:push` never creates it), add `--add-skin-check` to both commands. This works for DBs pushed before #99. A DB pushed from a newer schema already has the later migrations' columns, so `db:migrate` fails with `column "row_index" of relation "import_price_changes" already exists`. For a local dev DB, recreate it instead: `docker-compose down -v && docker-compose up -d`, then run `db:migrate` (and `db:seed`) as above.

### 5. Seed demo data (optional)

```bash
npm run db:seed
```

⚠️ **Warning:** This wipes all existing data and creates fresh demo tenants.

**Multi-tenant demo credentials:**

| Tenant | Email | Password | Use Case |
|--------|-------|----------|----------|
| Valley Beverage Distributors | `beer@demo.platen.app` | `demo123` | Beer wholesaler |
| Quick Mart | `cstore@demo.platen.app` | `demo123` | Convenience store |
| Fresh Valley Market | `grocery@demo.platen.app` | `demo123` | Grocery store |
| Premium Spirits Co | `spirits@demo.platen.app` | `demo123` | Wine/spirits distributor |
| Trendy Threads | `shopify@demo.platen.app` | `demo123` | Shopify retailer (imported catalog) |

Each tenant has:
- Unique catalog (brands, packages, items with UPCs)
- Retail customers/accounts with per-door pricing
- Ready-to-preview projects with quantities

See [docs/engineering/demo-seeds.md](docs/engineering/demo-seeds.md) for full demo walkthrough and tenant details.

### 6. Install Playwright browsers

```bash
npx playwright install chromium
```

### 7. Start the dev server

```bash
npm run dev
```

Open [http://localhost:3847](http://localhost:3847)

## Usage Walkthrough

### Sign Up / Sign In

1. Go to `/signup` to create a new account (on by default under `npm run dev`; a production build is invite-only unless `SIGNUP_ENABLED=true`, see [docs/eng/tenant-onboarding.md](docs/eng/tenant-onboarding.md))
2. Enter your business name, your name, email, and password
3. The first user becomes the account owner

Or use any demo credentials (see table above). Recommended for demos:
- **Beer Distributor:** `beer@demo.platen.app` / `demo123`
- **Grocery:** `grocery@demo.platen.app` / `demo123`

### Managing Items

1. Navigate to **Items** in the navigation
2. Click **Add Item** to create a new product
3. Fill in name, SKU, price, and optional description
4. Edit or delete items from the list

### Bulk CSV Import

Import brands, packages, and items in bulk using CSV files. Supports both Platen native format and **Shopify product exports**.

1. Navigate to **Import** in the navigation
2. Upload your CSV file (format is auto-detected)
3. Review the preview (errors and warnings are highlighted)
4. Click **Confirm Import** to process the data

#### Platen Format

**CSV Columns:**
| Column | Description | Required |
|--------|-------------|----------|
| `manufacturer_name` | Parent company name | No |
| `brand_name` | Brand name (creates/updates brand) | For brand/package |
| `brand_description` | Brand description | No |
| `package_name` | Package name (creates/updates package) | For package |
| `package_size` | Size value (e.g., "12", "0.5") | No |
| `package_unit` | Unit (e.g., "oz", "gal", "ct") | No |
| `package_description` | Package description | No |
| `item_name` | Item name | For item |
| `item_sku` | Unique SKU (matches existing items) | For item |
| `item_price` | Price (e.g., "4.99") | For item |
| `item_description` | Item description | No |

#### Shopify Export Format

Export products from Shopify Admin (Products → Export) and upload directly:
- **Vendor** → brand
- **Handle + Title** → package
- **Variant SKU** → item SKU (auto-generated if blank)
- **Variant Price** → price
- **Variant Barcode** → UPC
- Multi-variant products (sizes, colors) are fully supported

See [docs/engineering/shopify-csv-import.md](docs/engineering/shopify-csv-import.md) for full mapping details.

**Import behavior:**
- **Brands** are matched by name (case-insensitive). Existing brands get updated fields.
- **Packages** are matched by brand + package name. Requires brand in same row.
- **Items** are matched by SKU (case-insensitive). Updates price, name, description, and package link.
- Leave cells empty to skip that entity for a row.
- Items without package info are imported without a package link.

**Sample fixtures:**
- `src/fixtures/sample-catalog.csv` — Platen format
- `src/fixtures/shopify-export-sample.csv` — Shopify export format

### Creating Projects

1. Navigate to **Projects**
2. Click **New Project** to create a tag project
3. Give it a name and optional description

### Adding Items to Projects

1. Open a project to view its details
2. Use the right sidebar to add items from your catalog
3. Remove items from the project as needed

### Generating PDF Tags

1. Open a project with at least one item
2. Click **Generate PDF**
3. A PDF with shelf tags will download automatically

## Agent interface (MCP)

Platen exposes a typed service layer (`src/lib/platen/`) wrapped by a local **stdio MCP server**. Domain logic lives in the service; the MCP process is a thin transport adapter (so a future `--json` CLI can reuse the same layer).

### Run the MCP server

```bash
npm run mcp
```

Requires `DATABASE_URL` for DB-backed tools. `validate_catalog_csv` is read-only and works without a database.

### Tools

| Tool | Purpose |
|------|---------|
| `validate_catalog_csv` | Parse + anomaly report for Platen-format CSV (no DB) |
| `import_catalog_csv` | Tenant-scoped import; **`dryRun: true` by default** returns creates/updates/skips preview |
| `search_catalog` | Tenant-scoped search over brands, packages, and items |
| `create_tag_project` | Create a project and attach catalog items/quantities |
| `generate_project_pdf` | Generate shelf-tag PDF via the existing Playwright pipeline |

Every DB-backed tool requires `accountId` (tenant UUID). Errors are structured JSON (`code`, `message`, `field`, `hint`) so agents can self-correct.

### Example MCP client config

Cursor / Claude Desktop style (adjust the repo path):

```json
{
  "mcpServers": {
    "platen": {
      "command": "npm",
      "args": ["run", "mcp"],
      "cwd": "/path/to/platen",
      "env": {
        "DATABASE_URL": "postgresql://platen:platen_dev_password@localhost:5432/platen"
      }
    }
  }
}
```

### Evals

```bash
npm run eval                 # CSV graders + MCP/tool-use suite
npm run eval -- --suite csv
npm run eval -- --suite tool-use
npm run eval -- --list
```

See [evals/README.md](evals/README.md) for graders, golden cases, and the agent loop.

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server on port 3847 |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm test` | Run unit tests (Vitest) |
| `npm run eval` | Run CSV + tool-use evals (no API keys / no DB required) |
| `npm run mcp` | Start the local stdio MCP server |
| `npm run db:migrate` | Apply migrations in `drizzle/` (needs `DATABASE_URL` set; `db:migrate:local` reads `.env.local`) |
| `npm run db:baseline-mark` | Mark a DB built with `db:push` as at the baseline before its first `db:migrate` (`-- --dry-run` to check only) |
| `npm run db:generate` | Generate a migration from `src/db/schema.ts` changes |
| `npm run db:push` | Prototyping only: push schema changes straight to a throwaway local DB, with no migration recorded. Never use it on shared or prod DBs; commit schema changes as a migration via `db:generate` |
| `npm run db:studio` | Open Drizzle Studio |
| `npm run db:seed` | Seed database with demo data |

## PDF Generation: Why Playwright?

Platen uses Playwright for HTML/CSS to PDF conversion because:

1. **Full CSS support** - Modern CSS features like Grid, Flexbox, and print media queries work reliably
2. **Pixel-perfect rendering** - Uses Chromium's print engine for accurate, professional output
3. **No external dependencies** - No need for wkhtmltopdf, Prince, or other system tools
4. **Easy maintenance** - Tag layouts are just HTML/CSS, easy to customize without learning PDF libraries
5. **Page handling** - Automatic pagination with proper page breaks and margins
6. **Cross-platform** - Works identically on all platforms

The trade-off is that Playwright requires ~150MB for the Chromium browser, but this is acceptable for a server-side application and ensures consistent output quality.

## Database Schema

```
accounts
├── id (uuid)
├── name
└── timestamps

users
├── id (uuid)
├── account_id → accounts
├── email (unique)
├── password_hash
├── name
├── is_owner
└── timestamps

brands
├── id (uuid)
├── account_id → accounts
├── name
├── description
├── manufacturer_name
└── timestamps

packages
├── id (uuid)
├── account_id → accounts
├── brand_id → brands
├── name
├── size
├── unit
├── description
└── timestamps

items
├── id (uuid)
├── account_id → accounts
├── package_id → packages (optional)
├── name
├── sku
├── price (decimal)
├── description
└── timestamps

projects
├── id (uuid)
├── account_id → accounts
├── name
├── description
└── timestamps

project_items
├── id (uuid)
├── project_id → projects
├── item_id → items
├── quantity
└── timestamps
```

## Project Structure

```
src/
├── app/
│   ├── api/
│   │   ├── auth/          # Auth.js routes + signup
│   │   ├── brands/        # Brands CRUD API
│   │   ├── import/        # CSV import API
│   │   ├── items/         # Items CRUD API
│   │   ├── packages/      # Packages CRUD API
│   │   └── projects/      # Projects API + PDF generation
│   ├── dashboard/         # Protected app pages
│   │   ├── brands/        # Brands management UI
│   │   ├── import/        # CSV import UI
│   │   ├── items/         # Items management UI
│   │   └── projects/      # Projects management UI
│   ├── signin/            # Sign in page
│   ├── signup/            # Sign up page
│   └── page.tsx           # Landing page
├── components/
│   └── Nav.tsx            # Navigation component
├── db/
│   ├── index.ts           # Drizzle client
│   ├── schema.ts          # Database schema
│   └── seed.ts            # Seed script
├── fixtures/
│   └── sample-catalog.csv # Sample CSV for testing import
└── lib/
    ├── auth.ts            # Auth.js configuration
    ├── auth-types.ts      # TypeScript augmentations
    ├── pdf.ts             # PDF generation with Playwright
    └── platen/            # Typed service layer (MCP / future CLI)
├── mcp/
│   └── server.ts          # stdio MCP server (`npm run mcp`)
evals/                     # CSV + tool-use eval harness (`npm run eval`)
```

## License

[MIT](LICENSE)
