/**
 * Timestamps must be real UTC even when the database's default TimeZone isn't.
 *
 * Run against a scratch database whose default is not UTC, e.g.
 *   ALTER DATABASE scratch SET timezone TO 'America/New_York';
 *   DATABASE_URL=.../scratch npx vitest run src/db/timezone.db.test.ts
 * Skipped when DATABASE_URL is unset (the CI unit job has no Postgres).
 */
import { describe, it, expect, afterAll } from "vitest";
import postgres from "postgres";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("UTC per connection against Postgres", async () => {
  const { db } = await import("@/db");
  const { sql, eq } = await import("drizzle-orm");
  const { jobs } = await import("@/lib/jobs/schema");
  const queue = await import("@/lib/jobs/queue");
  const { formatEt } = await import("@/lib/report-problem");

  // A raw client WITHOUT the helper shows what the database default is.
  const raw = postgres(process.env.DATABASE_URL!, { max: 1 });
  const created: string[] = [];

  afterAll(async () => {
    for (const id of created) await db.delete(jobs).where(eq(jobs.id, id));
    await raw.end();
  });

  it("the app client's session TimeZone is UTC regardless of the database default", async () => {
    const [{ TimeZone: dbDefault }] = await raw`show "TimeZone"`;
    console.log(`database default TimeZone: ${dbDefault}`);
    const rows = (await db.execute(sql`show "TimeZone"`)) as unknown as { TimeZone: string }[];
    expect(rows[0].TimeZone).toBe("UTC");
  });

  it("a row stamped by now() reads back through the app layer as real UTC", async () => {
    const before = Date.now();
    const job = await queue.enqueue("test.timezone", { n: 1 }); // created_at DEFAULT now()
    created.push(job.id);
    const read = (await queue.getJob(job.id))!;
    const after = Date.now();

    for (const t of [read.createdAt, read.updatedAt, read.scheduledAt]) {
      expect(t.getTime()).toBeGreaterThanOrEqual(before - 5_000);
      expect(t.getTime()).toBeLessThanOrEqual(after + 5_000);
    }
    // ET display (#84 / report-problem) shows the real local time.
    const shown = formatEt(read.createdAt);
    expect([formatEt(new Date(before)), formatEt(new Date(after))]).toContain(shown);
    // And the API's ISO string is the same instant.
    expect(Math.abs(Date.parse(read.createdAt.toISOString()) - before)).toBeLessThan(5_000);
  });

  it("an explicit SQL now() insert also lands on UTC", async () => {
    const before = Date.now();
    const [row] = (await db.execute(
      sql`insert into jobs (type, payload, created_at, updated_at, scheduled_at)
          values ('test.timezone', '{}'::jsonb, now(), now(), now()) returning id`
    )) as unknown as { id: string }[];
    created.push(row.id);
    const read = (await queue.getJob(row.id))!;
    expect(Math.abs(read.createdAt.getTime() - before)).toBeLessThan(5_000);
  });
});
