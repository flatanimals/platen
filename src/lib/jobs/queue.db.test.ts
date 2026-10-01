/**
 * Queue claim guard against a real Postgres: a job released back to pending at
 * worker shutdown must stay pending when its old handler finishes late.
 *
 * Needs DATABASE_URL pointing at a migrated Platen database, for example
 *   export $(grep DATABASE_URL .env.local | xargs) && npx vitest run src/lib/jobs/queue.db.test.ts
 * Skipped when DATABASE_URL is unset (the CI unit job has no Postgres; the
 * mocked tests in queue.guard.test.ts cover the SQL guard there). Uses a
 * unique job type per run and deletes its rows afterwards.
 */
import { describe, it, expect, afterAll, vi } from "vitest";
import { randomUUID } from "crypto";
import type { JobResult } from "./types";

const hasDb = !!process.env.DATABASE_URL;

describe.skipIf(!hasDb)("job queue claim guard against Postgres", async () => {
  const { db } = await import("@/db");
  const { jobs } = await import("./schema");
  const { inArray } = await import("drizzle-orm");
  const queue = await import("./queue");
  const { startWorker, registerHandler } = await import("./worker");

  const created: string[] = [];
  const newType = () => `test.claim-guard.${randomUUID()}`;
  const enqueue = async (type: string) => {
    const job = await queue.enqueue(type, { n: 1 });
    created.push(job.id);
    return job;
  };

  afterAll(async () => {
    if (created.length) await db.delete(jobs).where(inArray(jobs.id, created));
  });

  it("job released at the shutdown timeout and completed late stays pending", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const type = newType();
    let finish!: () => void;
    let started = false;
    registerHandler(type, () => {
      started = true;
      return new Promise<JobResult>((r) => (finish = () => r({ success: true, data: "late-result" })));
    });
    const job = await enqueue(type);

    const stop = await startWorker({ types: [type], pollIntervalMs: 10 });
    await vi.waitFor(() => expect(started).toBe(true), { timeout: 5000 });
    expect((await queue.getJob(job.id))!.status).toBe("running");

    // Shutdown timeout hits while the handler is still busy.
    const result = await stop({ timeoutMs: 50 });
    expect(result).toEqual({ drained: false, released: [job.id] });
    const released = (await queue.getJob(job.id))!;
    expect(released.status).toBe("pending");
    expect(released.startedAt).toBeNull();
    expect(released.attempts).toBe(0);

    // The old handler finishes after the release: complete() must be a no-op.
    finish();
    await vi.waitFor(() =>
      expect(warn).toHaveBeenCalledWith(expect.stringContaining(`complete(${job.id}) ignored`))
    );
    const after = (await queue.getJob(job.id))!;
    expect(after.status).toBe("pending");
    expect(after.completedAt).toBeNull();
    expect(after.resultKey).toBeNull();
    expect(after.attempts).toBe(0);
    warn.mockRestore();
  });

  it("a stale claim cannot complete or fail a job another worker re-claimed", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const type = newType();
    const job = await enqueue(type);

    const first = (await queue.claim([type]))!;
    expect(first.id).toBe(job.id);
    await queue.release(first.id);
    await new Promise((r) => setTimeout(r, 5)); // distinct startedAt
    const second = (await queue.claim([type]))!;
    expect(second.id).toBe(job.id);
    expect(second.startedAt!.getTime()).not.toBe(first.startedAt!.getTime());

    expect(await queue.complete(first, { success: true, data: "stale" })).toBeNull();
    expect(await queue.fail(first, "stale failure")).toBeNull();
    let row = (await queue.getJob(job.id))!;
    expect(row.status).toBe("running");
    expect(row.lastError).toBeNull();

    const done = await queue.complete(second, { success: true, data: "fresh" });
    expect(done?.status).toBe("completed");
    row = (await queue.getJob(job.id))!;
    expect(row.resultKey).toBe("fresh");

    // Already completed: neither claim can change it any more.
    expect(await queue.fail(second, "too late")).toBeNull();
    expect((await queue.getJob(job.id))!.status).toBe("completed");
    warn.mockRestore();
  });

  it("fail() on the current claim still retries with backoff", async () => {
    const type = newType();
    await enqueue(type);
    const claimed = (await queue.claim([type]))!;
    const failed = await queue.fail(claimed, "boom");
    expect(failed?.status).toBe("pending");
    expect(failed?.lastError).toBe("boom");
    expect(failed!.scheduledAt.getTime()).toBeGreaterThan(Date.now());
  });
});
