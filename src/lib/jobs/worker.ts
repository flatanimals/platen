import { claim, complete, fail, release } from "./queue";
import type { Job, JobPayload, JobHandler, JobResult } from "./types";

interface WorkerOptions {
  types?: string[];
  concurrency?: number;
  pollIntervalMs?: number;
  onError?: (error: Error, job?: Job) => void;
}

const handlers = new Map<string, JobHandler<any, any>>();

export function registerHandler<T extends JobPayload, R = unknown>(
  type: string,
  handler: JobHandler<T, R>
): void {
  handlers.set(type, handler);
}

export function getHandler(type: string): JobHandler | undefined {
  return handlers.get(type);
}

async function processJob(job: Job): Promise<void> {
  const handler = handlers.get(job.type);

  if (!handler) {
    await fail(job.id, `No handler registered for job type: ${job.type}`, false);
    return;
  }

  try {
    const result = await handler(job);

    if (result.success) {
      await complete(job.id, result);
    } else {
      await fail(job.id, result.error || "Job failed without error message");
    }
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : String(error);
    await fail(job.id, errorMessage);
  }
}

export async function runOnce(options: WorkerOptions = {}): Promise<boolean> {
  const { types, onError } = options;

  try {
    const job = await claim(types);

    if (!job) {
      return false;
    }

    await processJob(job);
    return true;
  } catch (error) {
    if (onError && error instanceof Error) {
      onError(error);
    }
    return false;
  }
}

export interface StopOptions {
  /** How long to wait for in-flight jobs before releasing them. Default 25s. */
  timeoutMs?: number;
}

export interface StopResult {
  /** True if every in-flight job finished inside the timeout. */
  drained: boolean;
  /** Job ids handed back to the queue because they didn't finish in time. */
  released: string[];
}

/**
 * Stops polling, waits for in-flight jobs, and releases any job still
 * running after the timeout so another worker can pick it up.
 */
export type StopWorker = (options?: StopOptions) => Promise<StopResult>;

export async function startWorker(options: WorkerOptions = {}): Promise<StopWorker> {
  const {
    types,
    concurrency = 1,
    pollIntervalMs = 1000,
    onError,
  } = options;

  let running = true;
  const active = new Set<string>();

  const poll = async () => {
    while (running) {
      if (active.size >= concurrency) {
        await sleep(100);
        continue;
      }

      try {
        const job = await claim(types);

        if (job) {
          active.add(job.id);
          processJob(job)
            .catch((error) => {
              if (onError && error instanceof Error) {
                onError(error, job);
              }
            })
            .finally(() => {
              active.delete(job.id);
            });
        } else {
          await sleep(pollIntervalMs);
        }
      } catch (error) {
        if (onError && error instanceof Error) {
          onError(error);
        }
        await sleep(pollIntervalMs);
      }
    }
  };

  const loop = poll();

  return async ({ timeoutMs = 25_000 }: StopOptions = {}) => {
    running = false;
    const deadline = Date.now() + timeoutMs;

    while (active.size > 0 && Date.now() < deadline) {
      await sleep(100);
    }
    // Let the poll loop notice `running = false` (it may be mid-sleep).
    await Promise.race([loop, sleep(Math.max(0, deadline - Date.now()))]);

    const released: string[] = [];
    for (const id of Array.from(active)) {
      try {
        if (await release(id)) released.push(id);
      } catch (error) {
        if (onError && error instanceof Error) onError(error);
      }
    }

    return { drained: released.length === 0 && active.size === 0, released };
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
