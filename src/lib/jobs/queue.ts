import { eq, and, lte, sql, asc, isNull, inArray } from "drizzle-orm";
import { db } from "@/db";
import { jobs, type JobRecord } from "./schema";
import type {
  Job,
  JobPayload,
  JobStatus,
  EnqueueOptions,
  JobResult,
} from "./types";

function recordToJob<T extends JobPayload>(record: JobRecord): Job<T> {
  return {
    id: record.id,
    type: record.type,
    accountId: record.accountId ?? null,
    userId: record.userId ?? null,
    payload: record.payload as T,
    status: record.status,
    priority: record.priority,
    attempts: record.attempts,
    maxAttempts: record.maxAttempts,
    lastError: record.lastError,
    resultKey: record.resultKey,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    scheduledAt: record.scheduledAt,
    startedAt: record.startedAt,
    completedAt: record.completedAt,
  };
}

export async function enqueue<T extends JobPayload>(
  type: string,
  payload: T,
  options: EnqueueOptions = {}
): Promise<Job<T>> {
  const {
    priority = 0,
    maxAttempts = 3,
    scheduledAt = new Date(),
    accountId,
    userId,
  } = options;

  const [record] = await db
    .insert(jobs)
    .values({
      type,
      accountId: accountId ?? null,
      userId: userId ?? null,
      payload,
      priority,
      maxAttempts,
      scheduledAt,
    })
    .returning();

  return recordToJob<T>(record);
}

export async function claim(types?: string[]): Promise<Job | null> {
  const now = new Date();

  const baseConditions = [
    eq(jobs.status, "pending" as JobStatus),
    lte(jobs.scheduledAt, now),
  ];

  const whereCondition =
    types && types.length > 0
      ? and(...baseConditions, inArray(jobs.type, types))
      : and(...baseConditions);

  const [record] = await db
    .update(jobs)
    .set({
      status: "running" as JobStatus,
      startedAt: now,
      attempts: sql`${jobs.attempts} + 1`,
      updatedAt: now,
    })
    .where(
      and(
        whereCondition,
        eq(
          jobs.id,
          sql`(
            SELECT id FROM ${jobs}
            WHERE ${whereCondition}
            ORDER BY ${jobs.priority} DESC, ${jobs.scheduledAt} ASC
            LIMIT 1
            FOR UPDATE SKIP LOCKED
          )`
        )
      )
    )
    .returning();

  return record ? recordToJob(record) : null;
}

/**
 * Identifies one claim of a job: its id plus the `startedAt` that claim() set.
 * release() clears startedAt and a later claim() sets a new one, so a worker
 * still holding an old claim can no longer finish the job. A bare id only
 * guards on status = 'running'.
 */
export type JobClaim = string | Pick<Job, "id" | "startedAt">;

function claimCondition(jobOrId: JobClaim) {
  const id = typeof jobOrId === "string" ? jobOrId : jobOrId.id;
  const conditions = [eq(jobs.id, id), eq(jobs.status, "running" as JobStatus)];
  if (typeof jobOrId !== "string") {
    conditions.push(
      jobOrId.startedAt ? eq(jobs.startedAt, jobOrId.startedAt) : isNull(jobs.startedAt)
    );
  }
  return { id, where: and(...conditions)! };
}

function logStaleClaim(op: "complete" | "fail", id: string) {
  console.warn(
    `[jobs] ${op}(${id}) ignored: job is no longer running under this claim ` +
      `(released at shutdown, re-claimed, or cancelled)`
  );
}

/**
 * Marks a running job completed. Conditional: only succeeds while the job is
 * still `running` under the caller's claim. Returns null (and logs) when it is
 * a no-op, e.g. the job was released back to pending at shutdown and this is
 * the old handler finishing late.
 */
export async function complete(
  jobOrId: JobClaim,
  result: JobResult
): Promise<Job | null> {
  const now = new Date();
  const { id, where } = claimCondition(jobOrId);

  const [record] = await db
    .update(jobs)
    .set({
      status: "completed" as JobStatus,
      resultKey: result.data
        ? typeof result.data === "string"
          ? result.data
          : JSON.stringify(result.data)
        : null,
      completedAt: now,
      updatedAt: now,
    })
    .where(where)
    .returning();

  if (!record) {
    logStaleClaim("complete", id);
    return null;
  }
  return recordToJob(record);
}

/**
 * Records a failure (retry with backoff, or terminal). Same guard as
 * complete(): a no-op returning null when the job is no longer running under
 * the caller's claim.
 */
export async function fail(
  jobOrId: JobClaim,
  error: string,
  shouldRetry: boolean = true
): Promise<Job | null> {
  const now = new Date();
  const { id, where } = claimCondition(jobOrId);

  const [currentJob] = await db.select().from(jobs).where(where).limit(1);

  if (!currentJob) {
    logStaleClaim("fail", id);
    return null;
  }

  const canRetry = shouldRetry && currentJob.attempts < currentJob.maxAttempts;

  const backoffMs = Math.min(
    1000 * Math.pow(2, currentJob.attempts),
    30 * 60 * 1000
  );
  const nextScheduledAt = new Date(now.getTime() + backoffMs);

  // Re-check the guard on write: the job may have been released between the
  // read and this update.
  const [record] = await db
    .update(jobs)
    .set({
      status: canRetry ? ("pending" as JobStatus) : ("failed" as JobStatus),
      lastError: error,
      scheduledAt: canRetry ? nextScheduledAt : currentJob.scheduledAt,
      completedAt: canRetry ? null : now,
      updatedAt: now,
    })
    .where(where)
    .returning();

  if (!record) {
    logStaleClaim("fail", id);
    return null;
  }
  return recordToJob(record);
}

/**
 * Hand a claimed job back to the queue without counting the attempt. Used by
 * the worker on shutdown when a job can't finish inside the grace period.
 * Only touches jobs still marked running.
 */
export async function release(jobId: string): Promise<Job | null> {
  const now = new Date();

  const [record] = await db
    .update(jobs)
    .set({
      status: "pending" as JobStatus,
      startedAt: null,
      attempts: sql`GREATEST(${jobs.attempts} - 1, 0)`,
      updatedAt: now,
    })
    .where(and(eq(jobs.id, jobId), eq(jobs.status, "running" as JobStatus)))
    .returning();

  return record ? recordToJob(record) : null;
}

export async function cancel(jobId: string): Promise<Job | null> {
  const now = new Date();

  const [record] = await db
    .update(jobs)
    .set({
      status: "cancelled" as JobStatus,
      completedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(jobs.id, jobId),
        sql`${jobs.status} IN ('pending', 'running')`
      )
    )
    .returning();

  return record ? recordToJob(record) : null;
}

export async function getJob<T extends JobPayload = JobPayload>(
  jobId: string
): Promise<Job<T> | null> {
  const [record] = await db
    .select()
    .from(jobs)
    .where(eq(jobs.id, jobId))
    .limit(1);

  return record ? recordToJob<T>(record) : null;
}

export async function getJobStatus(
  jobId: string
): Promise<{ status: JobStatus; resultKey: string | null; error: string | null } | null> {
  const [record] = await db
    .select({
      status: jobs.status,
      resultKey: jobs.resultKey,
      lastError: jobs.lastError,
    })
    .from(jobs)
    .where(eq(jobs.id, jobId))
    .limit(1);

  if (!record) return null;

  return {
    status: record.status,
    resultKey: record.resultKey,
    error: record.lastError,
  };
}

export async function cleanupOldJobs(
  olderThanDays: number = 7
): Promise<number> {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - olderThanDays);

  const result = await db
    .delete(jobs)
    .where(
      and(
        sql`${jobs.status} IN ('completed', 'failed', 'cancelled')`,
        lte(jobs.completedAt, cutoff)
      )
    );

  return (result as unknown as { rowCount?: number }).rowCount ?? 0;
}
