# Post-deploy smoke check

**Owner:** Ops · **Gate:** G4 in [deploy-plan.md](deploy-plan.md) · **Scripts:** `scripts/smoke-prod.ts`, `scripts/create-smoke-tenant.ts`

After every deploy, CI runs `npm run smoke` against the live URL. If it exits non-zero, CI rolls the app back to the previous image. The script is host-agnostic: it talks to the app over HTTP only, so it works the same on Fly.io, another host, or `localhost`.

## What it checks

In order, with a 120 s cap on the whole run (`SMOKE_TIMEOUT_MS` overrides it):

1. **Sign-in page.** `GET /signin` returns 200.
2. **Sign-in.** The real Auth.js Credentials flow: `GET /api/auth/csrf`, then `POST /api/auth/callback/credentials` with the CSRF token, email and password. A session cookie must come back, `/api/auth/session` must name `SMOKE_USER_EMAIL`, and `GET /dashboard` must return 200 rather than redirect to `/signin`.
   - **Tenant guard, before anything is written.** `GET /api/account` (signed-in only; returns the caller's own `{ account: { id, name } }`) must name exactly the smoke tenant, `SMOKE_TENANT_NAME` from `src/lib/tenant-onboarding.ts`. Any other account fails with `SMOKE FAIL: account '<name>' is not the smoke tenant` and exit 1.
3. **One PDF through the worker.** Production renders PDFs on the async path (`ASYNC_PDF_ENABLED=true`): the app enqueues a `pdf.render` job and the `worker` process renders it with Chromium and stores it. The script:
   - second guard: refuses if the account has any project not named `smoke-check…`;
   - creates a throwaway project named `smoke-check <timestamp>` in the smoke tenant and adds the tenant's smoke item;
   - `POST /api/projects/{id}/pdf-async`, then polls `GET /api/jobs/{jobId}` every second until `completed`;
   - downloads the job's `downloadUrl` and checks it is nonzero and starts with `%PDF`;
   - deletes the project, pass or fail.

   The sync route (`GET /api/projects/{id}/pdf`, used by the Download PDF button today) is deliberately not used, because the gate is "a PDF renders through the worker".

On success it prints `PASS` and exits 0. On any failure it prints one line, `SMOKE FAIL: <reason>`, and exits 1. Examples:

```
SMOKE FAIL: GET /signin returned 502, expected 200
SMOKE FAIL: sign-in as smoke@… failed (HTTP 302 -> /signin?error=CredentialsSignin&code=credentials, no session cookie)
SMOKE FAIL: account 'Acme Market' is not the smoke tenant
SMOKE FAIL: GET /api/account returned 404; cannot confirm this is the smoke tenant
SMOKE FAIL: smoke@… has 2 non-smoke project(s); refusing to run outside the smoke tenant
SMOKE FAIL: POST /api/projects/{id}/pdf-async returned 400: Async PDF generation is not enabled
SMOKE FAIL: PDF job 2ed4… still 'pending' after 110s; is the worker running?
SMOKE FAIL: PDF job 2ed4… failed: No handler registered for job type: pdf.render
```

## The smoke tenant

The smoke check signs in only as a dedicated smoke-test tenant, **never a demo seed login or a real tenant**:

- `SMOKE_USER_EMAIL` / `SMOKE_USER_PASSWORD` must belong to the smoke tenant's user. The script refuses `@demo.platen.app` logins. Before it writes anything it runs two guards, so a real tenant's credentials can't be used by mistake:
  1. **Account name.** Right after sign-in, `GET /api/account` must return exactly `SMOKE_TENANT_NAME` ("Platen Smoke Test (automated, do not use)", defined in `src/lib/tenant-onboarding.ts` and re-exported by `scripts/create-smoke-tenant.ts`). Anything else, including a freshly onboarded real tenant with zero projects, stops the run with `SMOKE FAIL: account '<name>' is not the smoke tenant`. A non-200 from `/api/account` (for example an app build older than this endpoint) also stops it.
  2. **No foreign projects.** The account must have no project not named `smoke-check…`.

  The decision logic is in `src/lib/smoke-guard.ts` (unit tests in `smoke-guard.test.ts`).
- Create the tenant with `npm run smoke:tenant` (needs `DATABASE_URL` plus the same two env vars). It is idempotent: it creates the account **"Platen Smoke Test (automated, do not use)"**, its owner user and one item (SKU `SMOKE-001`) if they're missing, and on every run re-hashes the password. To rotate the secret, update it and rerun. It refuses an email that already belongs to another tenant, and demo logins.
- Real tenants are created with `npm run tenant:create` ([tenant-onboarding.md](tenant-onboarding.md)), which refuses the smoke tenant's reserved name.
- **Production never runs the demo seed.** `npm run db:seed` deletes every table's data and creates the five demo tenants. It is for dev and CI databases only.

### What a run leaves behind

Nothing in any real tenant: both guards run before the first write. The throwaway project is deleted. One `jobs` row and one stored PDF (`tenants/<smoke account id>/pdfs/…`) per run stay in the smoke tenant, because there is no job-delete API. They are scoped to the smoke account like any tenant's data, so no other tenant's projects or job history can see them. If they pile up, prune the smoke account's `jobs` rows and its storage prefix; nothing reads them.

## Calling it from CI

The deploy workflow (`.github/workflows/deploy.yml`, sketched in deploy-plan §8) needs a human or a `workflow`-scoped token to commit. `smoke:tenant` only needs the migrated DB, so it runs right after the migrate step and **before** `flyctl deploy`; `npm run smoke` runs after the deploy:

```yaml
      # after "Migrate", before "Deploy"
      - name: Smoke tenant (idempotent; never the demo seed)
        run: npm run smoke:tenant
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL_MIGRATE }}
          SMOKE_USER_EMAIL: ${{ secrets.SMOKE_USER_EMAIL }}
          SMOKE_USER_PASSWORD: ${{ secrets.SMOKE_USER_PASSWORD }}
      # ... Deploy (flyctl deploy) ...
      - name: Smoke check
        run: npm run smoke
        timeout-minutes: 3
        env:
          SMOKE_BASE_URL: https://goplaten.com
          SMOKE_USER_EMAIL: ${{ secrets.SMOKE_USER_EMAIL }}
          SMOKE_USER_PASSWORD: ${{ secrets.SMOKE_USER_PASSWORD }}
      - name: Auto-rollback app on failure
        if: failure() && env.PREV_IMAGE != ''
        run: flyctl deploy -a platen --image "$PREV_IMAGE" --wait-timeout 10m
```

- A non-zero exit from `npm run smoke` fails the step, so `if: failure()` rolls the app back. The rollback reverts the app, not the schema (see the expand/contract rule in deploy-plan §8).
- Secrets in the `production` environment: `SMOKE_USER_EMAIL` and `SMOKE_USER_PASSWORD`. They belong to the dedicated smoke user, not a real tenant. Use a password of at least 12 characters (`openssl rand -base64 24`).
- `smoke:tenant` needs DB access, so CI runs it with the migrate URL. For the first deploy it is run by hand right after the first migrate (setup checklist §5.3), so the restore drill has rows to compare; the CI step just keeps it idempotently up to date.

## Running it by hand

You need three processes against the same database: the web app, the worker, and the smoke script. The port is arbitrary (3875 below); just keep `NEXTAUTH_URL` and `SMOKE_BASE_URL` on the same one, and don't use 3847 if `npm run dev` is already on it.

App env, the **same for web and worker**:

| Var | Value |
|---|---|
| `DATABASE_URL` | the DB to test (migrated with `npm run db:migrate`) |
| `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `NEXTAUTH_URL=http://localhost:3875` | web only needs these, harmless for the worker |
| `ASYNC_PDF_ENABLED=true` | without it `pdf-async` returns 400 "Async PDF generation is not enabled" |
| `STORAGE_DRIVER=local` (or `s3` with the `S3_*` vars) | |
| `STORAGE_LOCAL_PATH=/tmp/platen-smoke-storage` | an **absolute** path shared by web and worker. The default `.storage` is relative to each process's working directory, and the worker writes the PDF that the web app serves at `/api/storage/…` |

```sh
# 1. smoke tenant (needs only the migrated DB). SMOKE_USER_PASSWORD must be at least 12 characters.
export SMOKE_USER_EMAIL=smoke@example.test SMOKE_USER_PASSWORD="$(openssl rand -base64 24)"
DATABASE_URL=… npm run smoke:tenant

# 2. web (terminal A, app env exported)
npm run build && node node_modules/next/dist/bin/next start -p 3875

# 3. worker (terminal B, same app env). The worker is src/worker/index.ts, bundled to dist/worker.js.
npm run build:worker && node dist/worker.js

# 4. smoke (terminal C)
SMOKE_BASE_URL=http://localhost:3875 npm run smoke
```

Without a running worker, step 3 of the check fails with "still 'pending' … is the worker running?", which is the correct result. The worker registers its handlers in `src/worker/boot.ts` (`bootWorker()` calls `registerAllHandlers()` before `startWorker()`), so "No handler registered for job type: pdf.render" means something other than `dist/worker.js` is claiming jobs.
