# Platen

SMB-first multi-tenant SaaS for retail shelf tags and POS print materials.

## Features

- **Multi-tenant accounts** - Each business gets their own isolated account
- **Catalog hierarchy** - Organize products with Brands → Packages → Items structure
- **Items catalog** - Manage products with name, SKU, price, and description
- **Projects** - Create tag projects and attach items from your catalog
- **PDF generation** - Generate print-ready shelf tags from any project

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

### 4. Push the database schema

```bash
npm run db:push
```

### 5. Seed demo data (optional)

```bash
npm run db:seed
```

This creates:
- Demo account: "Demo Grocery Store"
- Demo user: `demo@example.com` / `demo123`
- 10 sample grocery items
- A "Weekly Sale Tags" project with 5 items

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

1. Go to `/signup` to create a new account
2. Enter your business name, your name, email, and password
3. The first user becomes the account owner

Or use the demo credentials:
- Email: `demo@example.com`
- Password: `demo123`

### Managing Items

1. Navigate to **Items** in the navigation
2. Click **Add Item** to create a new product
3. Fill in name, SKU, price, and optional description
4. Edit or delete items from the list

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

## Available Scripts

| Command | Description |
|---------|-------------|
| `npm run dev` | Start development server on port 3847 |
| `npm run build` | Build for production |
| `npm run start` | Start production server |
| `npm run lint` | Run ESLint |
| `npm run db:push` | Push schema changes to database |
| `npm run db:generate` | Generate Drizzle migrations |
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
│   │   ├── items/         # Items CRUD API
│   │   └── projects/      # Projects API + PDF generation
│   ├── dashboard/         # Protected app pages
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
└── lib/
    ├── auth.ts            # Auth.js configuration
    ├── auth-types.ts      # TypeScript augmentations
    └── pdf.ts             # PDF generation with Playwright
```

## License

Private - All rights reserved.
