# Post-deploy smoke check

**Owner:** Ops · **Gate:** G4 in [deploy-plan.md](deploy-plan.md) · **Scripts:** `scripts/smoke-prod.ts`, `scripts/create-smoke-tenant.ts`

After every deploy, CI runs `npm run smoke` against the live URL. If it exits non-zero, CI rolls the app back to the previous image. The script is host-agnostic: it talks to the app over HTTP only, so it works the same on Fly.io, another host, or `localhost`.

## What it checks

In order, with a 120 s cap on the whole run (`SMOKE_TIMEOUT_MS` overrides it):

1. **Sign-in page.** `GET /signin` returns 200.
2. **Sign-in.** The real Auth.js Credentials flow: `GET /api/auth/csrf`, then `POST /api/auth/callback/credentials` with the CSRF token, email and password. A session cookie must come back, `/api/auth/session` must name `SMOKE_USER_EMAIL`, and `GET /dashboard` must return 200 rather than redirect to `/signin`.
3. **One PDF through the worker.** Production renders PDFs on the async path (`ASYNC_PDF_ENABLED=true`): the app enqueues a `pdf.render` job and the `worker` process renders it with Chromium and stores it. The script:
   - creates a throwaway project named `smoke-check <timestamp>` in the smoke tenant and adds the tenant's smoke item;
   - `POST /api/projects/{id}/pdf-async`, then polls `GET /api/jobs/{jobId}` every second until `completed`;
   - downloads the job's `downloadUrl` and checks it is nonzero and starts with `%PDF`;
   - deletes the project, pass or fail.

   The sync route (`GET /api/projects/{id}/pdf`, used by the Download PDF button today) is deliberately not used, because the gate is "a PDF renders through the worker".

On success it prints `PASS` and exits 0. On any failure it prints one line, `SMOKE FAIL: <reason>`, and exits 1. Examples:

```
SMOKE FAIL: GET /signin returned 502, expected 200
SMOKE FAIL: sign-in as smoke@… failed (HTTP 302 -> /signin?error=CredentialsSignin&code=credentials, no session cookie)
SMOKE FAIL: POST /api/projects/{id}/pdf-async returned 400: Async PDF generation is not enabled
SMOKE FAIL: PDF job 2ed4… still 'pending' after 110s; is the worker running?
SMOKE FAIL: PDF job 2ed4… failed: No handler registered for job type: pdf.render
```

## The smoke tenant

The smoke check signs in only as a dedicated smoke-test tenant, **never a demo seed login or a real tenant**:

- `SMOKE_USER_EMAIL` / `SMOKE_USER_PASSWORD` must belong to the smoke tenant's user. The script refuses `@demo.platen.app` logins. Before it writes anything it also refuses an account that has any project not named `smoke-check…`, so a real tenant's credentials can't be used by mistake.
- Create the tenant with `npm run smoke:tenant` (needs `DATABASE_URL` plus the same two env vars). It is idempotent: it creates the account **"Platen Smoke Test (automated, do not use)"**, its owner user and one item (SKU `SMOKE-001`) if they're missing, and on every run re-hashes the password. To rotate the secret, update it and rerun. It refuses an email that already belongs to another tenant, and demo logins.
- Real tenants are created with `npm run tenant:create` ([tenant-onboarding.md](tenant-onboarding.md)), which refuses the smoke tenant's reserved name.
- **Production never runs the demo seed.** `npm run db:seed` deletes every table's data and creates the five demo tenants. It is for dev and CI databases only.

### What a run leaves behind

Nothing in any real tenant. The throwaway project is deleted. One `jobs` row and one stored PDF (`tenants/<smoke account id>/pdfs/…`) per run stay in the smoke tenant, because there is no job-delete API. They are scoped to the smoke account like any tenant's data, so no other tenant's projects or job history can see them. If they pile up, prune the smoke account's `jobs` rows and its storage prefix; nothing reads them.

## Calling it from CI

The deploy workflow (`.github/workflows/deploy.yml`, sketched in deploy-plan §8) needs a human or a `workflow`-scoped token to commit. After `flyctl deploy`:

```yaml
      - name: Smoke tenant (idempotent; never the demo seed)
        run: npm run smoke:tenant
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL_MIGRATE }}
          SMOKE_USER_EMAIL: ${{ secrets.SMOKE_USER_EMAIL }}
          SMOKE_USER_PASSWORD: ${{ secrets.SMOKE_USER_PASSWORD }}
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
- `smoke:tenant` needs DB access, so CI runs it with the migrate URL. Running it once by hand after the first deploy also works, since it only has to exist.

## Running it by hand

```sh
SMOKE_BASE_URL=http://localhost:3875 \
SMOKE_USER_EMAIL=smoke@example.test SMOKE_USER_PASSWORD='…' npm run smoke
```

The app needs `ASYNC_PDF_ENABLED=true` and a running worker. Until `src/worker.ts` exists (deploy-plan §11), nothing calls `startWorker()`, so step 3 fails with "still 'pending' … is the worker running?". That is the correct result. A worker must call `registerAllHandlers()` before `startWorker()`, or jobs fail with "No handler registered for job type: pdf.render".
