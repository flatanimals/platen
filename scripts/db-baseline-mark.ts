/**
 * One-time, idempotent: mark a database that was built with `db:push` (the
 * shared dev DB, old CI/demo DBs) as already at the `0000_baseline` migration,
 * so `drizzle-kit migrate` skips the baseline and only applies newer files.
 *
 *   DATABASE_URL=... npx tsx scripts/db-baseline-mark.ts            # check + mark
 *   DATABASE_URL=... npx tsx scripts/db-baseline-mark.ts --dry-run  # check only
 *   DATABASE_URL=... npx tsx scripts/db-baseline-mark.ts --add-skin-check
 *       # also add the 0004 CHECK constraint if push skipped it (fails if
 *       # any accounts.skin value is outside 'distributor'/'retailer')
 *
 * Refuses to mark: an empty DB (run `npm run db:migrate` instead), a DB that
 * is missing any baseline table/column, or a DB without accounts_skin_check
 * (unless --add-skin-check). Never used on prod: prod starts from migrate.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createPgClient } from "../src/db/connection";

const MIGRATIONS_DIR = path.resolve(__dirname, "..", "drizzle");
const SCHEMA = "drizzle";
const TABLE = "__drizzle_migrations";

interface JournalEntry { idx: number; when: number; tag: string }
interface Snapshot {
  tables: Record<string, { name: string; schema: string; columns: Record<string, { name: string }> }>;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run");
  const addSkinCheck = args.has("--add-skin-check");
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");

  const journal = JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, "meta/_journal.json"), "utf8")) as { entries: JournalEntry[] };
  const baseline = journal.entries.find((e) => e.idx === 0);
  if (!baseline || baseline.tag !== "0000_baseline") throw new Error("journal entry 0 is not 0000_baseline");
  const sqlText = readFileSync(path.join(MIGRATIONS_DIR, `${baseline.tag}.sql`), "utf8");
  // Same hash drizzle-orm's migrator computes (sha256 of the whole file).
  const hash = createHash("sha256").update(sqlText).digest("hex");
  const snapshot = JSON.parse(readFileSync(path.join(MIGRATIONS_DIR, "meta/0000_snapshot.json"), "utf8")) as Snapshot;

  const sql = createPgClient(url, { max: 1, onnotice: () => undefined });
  try {
    // 1. Already marked?
    const [{ exists: hasTable }] = await sql<{ exists: boolean }[]>`
      select to_regclass(${`${SCHEMA}.${TABLE}`}) is not null as exists`;
    if (hasTable) {
      const rows = await sql<{ hash: string; created_at: string }[]>`
        select hash, created_at from ${sql(SCHEMA)}.${sql(TABLE)} order by created_at`;
      if (rows.some((r) => Number(r.created_at) >= baseline.when)) {
        console.log(`already at or past ${baseline.tag}; nothing to do`);
        return;
      }
      if (rows.length > 0) throw new Error(`${SCHEMA}.${TABLE} has rows older than the baseline; inspect by hand`);
    }

    // 2. Does the DB actually look like the baseline schema?
    const cols = await sql<{ table_name: string; column_name: string }[]>`
      select table_name, column_name from information_schema.columns where table_schema = 'public'`;
    const have = new Map<string, Set<string>>();
    for (const c of cols) {
      if (!have.has(c.table_name)) have.set(c.table_name, new Set());
      have.get(c.table_name)!.add(c.column_name);
    }
    const tables = Object.values(snapshot.tables);
    if (tables.every((t) => !have.has(t.name))) {
      throw new Error("no baseline tables found: this looks like an empty DB, run `npm run db:migrate` instead");
    }
    const missing: string[] = [];
    for (const t of tables) {
      const got = have.get(t.name);
      if (!got) { missing.push(t.name); continue; }
      for (const c of Object.values(t.columns)) if (!got.has(c.name)) missing.push(`${t.name}.${c.name}`);
    }
    if (missing.length) throw new Error(`DB is not at the baseline schema; missing: ${missing.join(", ")}`);

    // 3. The CHECK constraint push never created (legacy 0004).
    const [{ n: checkCount }] = await sql<{ n: number }[]>`
      select count(*)::int as n from pg_constraint
      where conname = 'accounts_skin_check' and conrelid = 'public.accounts'::regclass`;
    if (checkCount === 0) {
      if (!addSkinCheck) throw new Error("accounts_skin_check is missing; rerun with --add-skin-check");
      const [{ n: bad }] = await sql<{ n: number }[]>`
        select count(*)::int as n from accounts where skin not in ('distributor', 'retailer')`;
      if (bad > 0) throw new Error(`${bad} accounts rows have an invalid skin; fix them first`);
      if (!dryRun) {
        await sql`ALTER TABLE "accounts" ADD CONSTRAINT "accounts_skin_check" CHECK ("skin" IN ('distributor', 'retailer'))`;
        console.log("added accounts_skin_check");
      } else console.log("[dry-run] would add accounts_skin_check");
    }

    if (dryRun) {
      console.log(`[dry-run] schema matches; would mark ${baseline.tag} (created_at=${baseline.when})`);
      return;
    }

    // 4. Mark, using the same table DDL drizzle-orm creates.
    await sql.begin(async (tx) => {
      await tx`CREATE SCHEMA IF NOT EXISTS ${tx(SCHEMA)}`;
      await tx`CREATE TABLE IF NOT EXISTS ${tx(SCHEMA)}.${tx(TABLE)} (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at bigint)`;
      await tx`insert into ${tx(SCHEMA)}.${tx(TABLE)} (hash, created_at) values (${hash}, ${baseline.when})`;
    });
    console.log(`marked ${baseline.tag} as applied (created_at=${baseline.when})`);
  } finally {
    await sql.end();
  }
}

main().catch((error) => {
  console.error(`db-baseline-mark: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
});
