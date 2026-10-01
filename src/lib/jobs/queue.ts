import { eq, and, lte, sql, asc } from "drizzle-orm";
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
      ? and(...baseConditions, sql`${jobs.type} = ANY(${types})`)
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

export async function complete(
  jobId: string,
  result: JobResult
): Promise<Job | null> {
  const now = new Date();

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
    .where(eq(jobs.id, jobId))
    .returning();

  return record ? recordToJob(record) : null;
}

export async function fail(
  jobId: string,
  error: string,
  shouldRetry: boolean = true
): Promise<Job | null> {
  const now = new Date();

  const [currentJob] = await db
    .select()
    .from(jobs)
    .where(eq(jobs.id, jobId))
    .limit(1);

  if (!currentJob) return null;

  const canRetry = shouldRetry && currentJob.attempts < currentJob.maxAttempts;

  const backoffMs = Math.min(
    1000 * Math.pow(2, currentJob.attempts),
    30 * 60 * 1000
  );
  const nextScheduledAt = new Date(now.getTime() + backoffMs);

  const [record] = await db
    .update(jobs)
    .set({
      status: canRetry ? ("pending" as JobStatus) : ("failed" as JobStatus),
      lastError: error,
      scheduledAt: canRetry ? nextScheduledAt : currentJob.scheduledAt,
      completedAt: canRetry ? null : now,
      updatedAt: now,
    })
    .where(eq(jobs.id, jobId))
    .returning();

  return record ? recordToJob(record) : null;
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
