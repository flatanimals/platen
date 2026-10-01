# Tenant onboarding (invite-only soft launch)

**Owner:** Ops · **Script:** `scripts/create-tenant.ts` (`npm run tenant:create`) · **Related:** [deploy-plan.md](deploy-plan.md), [smoke-check.md](smoke-check.md)

During the soft launch Platen is **invite-only**. Self-serve signup is turned off by the app (see [Self-serve signup is off](#self-serve-signup-is-off-signup_enabled)) and there is no email code yet, so every tenant is created by hand with `npm run tenant:create`, and Fletch hands the owner their one-time password himself, out of band.

## Order of operations

1. **Pilot gates first.** The restore drill (gate **G3**, [deploy-plan §10.5](deploy-plan.md#105-restore-drill-pilot-gate-g3-then-monthly)) must have passed, with the result logged, **before any real tenant's data goes in**. That includes the tenant's account row: don't run `tenant:create` against production until G3 is green. Migrations (G2) and the smoke check (G4) come before it too.
2. **Create the tenant** (needs DB access, the same migrate URL CI uses for `smoke:tenant`):

   ```sh
   DATABASE_URL="$DATABASE_URL_MIGRATE" npm run tenant:create -- \
     --name "Corner Grocer" --email owner@cornergrocer.example \
     --owner-name "Rita Retail" --skin retailer
   ```

3. **Hand over the password.** The script prints `ONE-TIME PASSWORD for <email> …: <password>` once, to the terminal of whoever ran it. Fletch gives it to the tenant owner himself, out of band (phone, in person, or another channel he trusts). Then clear the terminal or scrollback.
4. **The owner signs in** at `/signin` with the email exactly as printed (stored lowercase; sign-in matches the email exactly) and the one-time password, and should change it as soon as the app lets them (see Known gaps).
5. **The owner sets up their own catalog** (Import or Items). The script creates no seed data and no demo items.

## The script

| Flag | Required | Meaning |
|---|---|---|
| `--name "<tenant name>"` | yes | `accounts.name`. Whitespace is collapsed. Matching is case-insensitive. |
| `--email <email>` | yes | Owner login (`users.email`), stored lowercase. |
| `--owner-name "<name>"` | yes | Owner display name (`users.name`). |
| `--skin retailer\|distributor` | yes | `accounts.skin`, same values as the `accounts_skin_check` constraint. |
| `--reset-password` | no | Issue a new one-time password for an existing owner. |

`DATABASE_URL` comes from the environment. Flags also accept `--flag=value`. `--help` prints usage.

**What it does, in one transaction** (serialised with a Postgres advisory lock so two runs can't race):

- No account by that name and no user with that email: it creates the account with the given skin, plus the owner user (`is_owner = true`), and prints a new one-time password.
- Account and owner already exist (same name and email): it creates nothing new and **leaves the password alone**. It syncs the owner's display name if that changed. With `--reset-password` it replaces the password hash and prints a new one-time password. A rerun is always safe.
- Output is one `TENANT OK: …` line with the account id and skin, plus the `ONE-TIME PASSWORD` line only when a password was created or reset.

**Passwords.** The password is 24 random bytes from `crypto.randomBytes`, base64url-encoded (32 characters). Only its bcrypt hash (cost 12, same as signup) is stored. It is printed to stdout once and never written to a file, log, or the database in clear text. Don't paste it into chat, tickets, PRs, CI logs, or docs. **Don't run `tenant:create` in CI**, because CI logs would capture the password. If one leaks, rerun with `--reset-password`.

**Guard rails.** Each prints `TENANT FAIL: <reason>` and exits 1 without writing anything:

- an `@demo.platen.app` email (a demo seed login);
- an email that already belongs to a different tenant;
- the reserved name `Platen Smoke Test (automated, do not use)` (owned by `npm run smoke:tenant`);
- a missing or invalid `--skin`, or a skin that differs from an existing tenant's (it won't change a live tenant's skin);
- an existing tenant name that already has a different user (use that email, or pick another name), or several tenants with the same name;
- a missing or invalid flag, an invalid email, or no `DATABASE_URL`.

The validation and decision logic is in `src/lib/tenant-onboarding.ts`, unit tested in `src/lib/tenant-onboarding.test.ts`.

## Self-serve signup is off (`SIGNUP_ENABLED`)

The app enforces invite-only with the `SIGNUP_ENABLED` env var (`src/lib/signup.ts`, unit tested in `src/lib/signup.test.ts` and `src/app/api/auth/signup/route.test.ts`).

| `SIGNUP_ENABLED` | Result |
|---|---|
| `true` / `1` / `yes` / `on` | signup on, in any environment |
| `false` / `0` / `no` / `off` | signup off, in any environment |
| unset or empty | **off** when `NODE_ENV=production` (`next build` + `next start`, the Docker image, CI e2e); on under `next dev` and vitest |
| anything else (a typo) | off (fails closed) |

When signup is off:

- `POST /api/auth/signup` returns **403** `{"error":"Platen is invite-only right now. Self-serve signup is turned off.","code":"signup_disabled"}` before it reads the body or touches the database, so nothing is created.
- `/signup` shows "Platen is invite-only right now" with a Sign in button instead of the form.
- `/signin` has no "Sign up" link, and the "Try the demo" buttons (they pointed at `/signup`) are hidden on `/` and `/distributors`.

The signup route was the only code path that creates accounts or users; `tenant:create` and `smoke:tenant` are Ops scripts that write to the database directly and don't depend on the flag.

Production sets `SIGNUP_ENABLED=false` explicitly ([deploy-plan §9](deploy-plan.md#9-secrets-and-env-vars)), though the default is already off. Don't set it to `true` during the soft launch.

**Why the default depends on `NODE_ENV`:** production has to be safe without anyone remembering a variable, so a production build is off unless someone turns it on. Local `npm run dev` keeps the signup form working for development. CI e2e runs `npm run start` (production mode) with no `SIGNUP_ENABLED`, so CI tests the invite-only behaviour production ships with. No e2e test signs up (they all sign in as seeded demo tenants), so CI needed no workflow change. `e2e/signup-gate.spec.ts` checks the off state by default. To run e2e against a server with signup on (for example `npm run dev`), set `E2E_SIGNUP_ENABLED=true` for the Playwright runner.

## Known gaps (soft launch)

- **No force-change-on-first-sign-in.** The app has no must-change-password flag and no change-password screen. The one-time password stays valid until someone reruns with `--reset-password`. This is a known soft-launch gap. Follow-up: a `must_change_password` column set by this script and enforced at sign-in.
- **No email.** No invite or reset emails exist (deploy-plan §2), so the handover is manual until Resend templates land.
