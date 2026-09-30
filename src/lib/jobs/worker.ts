import { claim, complete, fail } from "./queue";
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

export async function startWorker(options: WorkerOptions = {}): Promise<() => void> {
  const {
    types,
    concurrency = 1,
    pollIntervalMs = 1000,
    onError,
  } = options;

  let running = true;
  let activeJobs = 0;

  const poll = async () => {
    while (running) {
      if (activeJobs >= concurrency) {
        await sleep(100);
        continue;
      }

      try {
        const job = await claim(types);

        if (job) {
          activeJobs++;
          processJob(job)
            .catch((error) => {
              if (onError && error instanceof Error) {
                onError(error, job);
              }
            })
            .finally(() => {
              activeJobs--;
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

  poll();

  return () => {
    running = false;
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
