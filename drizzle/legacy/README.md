# Legacy hand-written migrations (history only)

These are the original 0001–0005 files. `drizzle-kit migrate` does **not** read this folder.
Their effect, including 0004's `accounts_skin_check` CHECK, is folded into
`drizzle/0000_baseline.sql`. To mark a database built with `db:push`, use
`npm run db:baseline-mark` (see `docs/eng/deploy-plan.md` §10.2).
