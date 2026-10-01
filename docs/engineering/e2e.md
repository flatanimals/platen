# End-to-End Testing

Platen uses [Playwright](https://playwright.dev/) for end-to-end testing.

## Overview

The e2e tests cover:

1. **Golden path tests** for all 5 demo tenants:
   - Login → Dashboard (catalog visible with brands/items count > 0)
   - Open seeded project → Preview renders tags
   - Download PDF succeeds (application/pdf, non-trivial size, page count > 0)

2. **Shopify CSV import test**:
   - Upload Shopify fixture CSV as shopify tenant
   - See preview counts
   - Confirm import
   - Re-import shows zero duplicates (all updated, 0 new)

## Demo Tenants Tested

| Tenant | Email | Seeded Project |
|--------|-------|----------------|
| Valley Beverage Distributors | `beer@demo.platen.app` | Joe's Weekly Tags |
| Quick Mart | `cstore@demo.platen.app` | Weekly Sale Tags |
| Fresh Valley Market | `grocery@demo.platen.app` | Weekly Ad Tags |
| Premium Spirits Co | `spirits@demo.platen.app` | Downtown Liquors Shelf Tags |
| Trendy Threads | `shopify@demo.platen.app` | Summer Sale Tags |

All tenants use password: `demo123`

## Running Locally

### Prerequisites

1. PostgreSQL running (via Docker or local install)
2. Database seeded with demo data

```bash
# Start Postgres
docker compose up -d

# Push schema and seed
npm run db:push
npm run db:seed

# Build the app
npm run build
```

### Run Tests

```bash
# Run all e2e tests (requires app to be running)
npm run start &
npm run e2e

# Or use Playwright's UI mode for debugging
npm run e2e:ui
```

`e2e/change-password.spec.ts` needs `DATABASE_URL` set for the Playwright process too (CI sets it). The seeded `demo123` is below the 8-character minimum for new passwords, so the spec resets `cstore`'s hash in the database afterwards (`e2e/db-reset.ts`). Without `DATABASE_URL` the spec is skipped.

### Run with Playwright Test Server

Alternatively, configure Playwright to start the server automatically by adding to `playwright.config.ts`:

```typescript
webServer: {
  command: 'npm run start',
  url: 'http://localhost:3847',
  reuseExistingServer: !process.env.CI,
},
```

## CI Integration

The e2e tests run in GitHub Actions as a separate job from the build job.

### CI Job: `e2e`

- Uses PostgreSQL 16 service container
- Pushes schema (`npm run db:push`)
- Seeds demo data (`npm run db:seed`)
- Builds the app (`npm run build`)
- Starts the server and runs tests
- Uploads Playwright HTML report as artifact on failure

### Viewing Failed Test Reports

When e2e tests fail in CI:

1. Go to the failed workflow run
2. Download the `playwright-report` artifact
3. Open `index.html` in a browser to see detailed failure info, screenshots, and traces

## Test Structure

```
e2e/
├── fixtures.ts           # Tenant data, login helpers
├── golden-path.spec.ts   # Parameterized golden path tests for all 5 tenants
└── shopify-import.spec.ts # Shopify CSV import workflow test
```

## Adding New Tests

1. Add test files to `e2e/` directory with `.spec.ts` extension
2. Use fixtures from `fixtures.ts` for tenant data and login helpers
3. Use `data-testid` attributes for stable selectors
4. Run locally to verify before pushing

## Debugging Tips

- **Screenshots on failure**: Enabled by default, saved to `test-results/`
- **Traces**: Recorded on first retry, viewable with `npx playwright show-trace`
- **UI mode**: `npm run e2e:ui` for interactive debugging
- **Headed mode**: `npx playwright test --headed` to see browser

## Configuration

See `playwright.config.ts` for full configuration:

- Browser: Chromium only (for speed)
- Timeout: 60s per test
- Retries: 2 in CI, 0 locally
- Workers: 1 (serial execution to avoid db conflicts)
